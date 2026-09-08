"""Guards on the production configuration.

The whole game lives in one process's memory, which makes a couple of deploy
settings load-bearing in a way that is easy to undo by accident.
"""
import os
import re
import subprocess
import sys
from pathlib import Path

import pytest

import app as server

ROOT = Path(__file__).resolve().parents[2]


def run_import(env):
    """Import app.py in a fresh interpreter with the given environment."""
    base = {"PATH": os.environ.get("PATH", "/usr/bin:/bin"),
            "BOT_TICKER": "off", "HOME": os.environ.get("HOME", "/tmp")}
    return subprocess.run(
        [sys.executable, "-c",
         "import app; print(app.IS_PRODUCTION, repr(app.CORS_ORIGINS), "
         "app.app.config['SEND_FILE_MAX_AGE_DEFAULT'])"],
        cwd=ROOT / "backend", capture_output=True, text=True, env={**base, **env})


# ------------------------------------------------------------------ secrets
def test_production_refuses_to_boot_without_a_secret_key():
    result = run_import({"APP_ENV": "production"})
    assert result.returncode != 0
    assert "SECRET_KEY must be set" in result.stderr


def test_production_boots_with_a_secret_key():
    result = run_import({"APP_ENV": "production", "SECRET_KEY": "s3cret"})
    assert result.returncode == 0, result.stderr
    assert result.stdout.startswith("True")


def test_development_still_works_with_no_configuration():
    result = run_import({})
    assert result.returncode == 0, result.stderr
    assert result.stdout.startswith("False")


# --------------------------------------------------------------------- cors
def test_production_allows_only_the_same_origin_by_default():
    result = run_import({"APP_ENV": "production", "SECRET_KEY": "s"})
    assert "[]" in result.stdout, "production should not answer cross-origin sockets"


def test_development_is_permissive_so_the_vite_dev_server_can_connect():
    assert run_import({}).stdout.split()[1] == "'*'"


def test_extra_origins_can_be_allowed_explicitly():
    result = run_import({"APP_ENV": "production", "SECRET_KEY": "s",
                         "ALLOWED_ORIGINS": "https://a.example, https://b.example"})
    assert "'https://a.example'" in result.stdout
    assert "'https://b.example'" in result.stdout


# ------------------------------------------------------------------ caching
def test_assets_are_cached_hard_in_production_and_never_in_development():
    assert run_import({"APP_ENV": "production", "SECRET_KEY": "s"}).stdout.split()[-1] \
        == str(60 * 60 * 24 * 365)
    assert run_import({}).stdout.split()[-1] == "0"


# ------------------------------------------------------------------- ticker
def test_the_bot_driver_starts_only_once():
    server.start_ticker()
    server.start_ticker()          # must not spawn a second driver
    drivers = [t for t in __import__("threading").enumerate() if t.name == "bot-ticker"]
    assert len(drivers) <= 1


def test_the_bot_driver_starts_on_import_for_a_wsgi_server():
    # gunicorn imports the module and never calls main(), so if this regressed
    # the bots would never move and no trick would ever resolve.
    result = subprocess.run(
        [sys.executable, "-c",
         "import threading, time, app; time.sleep(0.4); "
         "print([t.name for t in threading.enumerate()])"],
        cwd=ROOT / "backend", capture_output=True, text=True,
        env={"PATH": os.environ.get("PATH", "/usr/bin:/bin"),
             "HOME": os.environ.get("HOME", "/tmp")})
    assert "bot-ticker" in result.stdout, result.stderr


# ------------------------------------------------------- deployment settings
@pytest.mark.skipif(not (ROOT / "Dockerfile").exists(), reason="no Dockerfile")
def test_the_container_runs_exactly_one_worker():
    # Two workers would mean two copies of every room: players who joined the
    # same table would be dealt different games.
    dockerfile = (ROOT / "Dockerfile").read_text()
    assert re.search(r"--workers\s+1\b", dockerfile), \
        "the in-memory game state only works with a single worker"
    assert "--worker-class gthread" in dockerfile, \
        "gthread is what gives simple-websocket a raw socket to upgrade"
    assert "--chdir backend" in dockerfile, \
        "app.py imports game.* as top-level modules"


@pytest.mark.skipif(not (ROOT / "render.yaml").exists(), reason="no render.yaml")
def test_the_blueprint_does_not_scale_out_or_add_a_database():
    blueprint = (ROOT / "render.yaml").read_text()
    assert "numInstances" not in blueprint or "numInstances: 1" in blueprint
    assert "databases:" not in blueprint, "this game has nothing to persist"
    assert "healthCheckPath: /api/health" in blueprint
    assert "generateValue: true" in blueprint, "SECRET_KEY should not be hard coded"
