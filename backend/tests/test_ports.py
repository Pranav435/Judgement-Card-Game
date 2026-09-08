"""Choosing a port to listen on.

Port 5000 is taken by AirPlay Receiver on macOS and 5001 by an older copy of
this server often enough that "address already in use" should never be how the
game greets you.
"""
import socket
from contextlib import contextmanager

import app as server


@contextmanager
def occupied(port=0, host="127.0.0.1"):
    """Hold a port open for the duration of the block."""
    sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    sock.bind((host, port))
    sock.listen(1)
    try:
        yield sock.getsockname()[1]
    finally:
        sock.close()


def test_a_free_port_is_reported_free():
    with occupied() as taken:
        pass  # closed again on the way out
    assert server.port_is_free(taken, "127.0.0.1")


def test_a_busy_port_is_reported_busy():
    with occupied() as taken:
        assert server.port_is_free(taken, "127.0.0.1") is False


def test_ports_outside_the_valid_range_are_rejected():
    for bad in (0, -1, 65536, 99999):
        assert server.port_is_free(bad, "127.0.0.1") is False


def test_the_preferred_port_is_used_when_it_is_free():
    with occupied() as free:
        pass
    assert server.find_port(free, "127.0.0.1") == free


def test_a_busy_port_is_stepped_over():
    with occupied() as taken:
        chosen = server.find_port(taken, "127.0.0.1")
    assert chosen > taken
    assert server.port_is_free(chosen, "127.0.0.1")


def test_a_run_of_busy_ports_is_stepped_over():
    with occupied() as first:
        second = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        third = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        try:
            second.bind(("127.0.0.1", first + 1))
            second.listen(1)
            third.bind(("127.0.0.1", first + 2))
            third.listen(1)
            chosen = server.find_port(first, "127.0.0.1")
        finally:
            second.close()
            third.close()
    assert chosen >= first + 3


def test_the_operating_system_picks_when_the_whole_window_is_busy():
    with occupied() as first:
        second = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        try:
            second.bind(("127.0.0.1", first + 1))
            second.listen(1)
            chosen = server.find_port(first, "127.0.0.1", attempts=2)
        finally:
            second.close()
    assert chosen not in (first, first + 1)
    assert 1 <= chosen <= 65535


def test_the_chosen_port_can_actually_be_bound():
    port = server.find_port(5001, "127.0.0.1")
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.bind(("127.0.0.1", port))    # raises if find_port lied
