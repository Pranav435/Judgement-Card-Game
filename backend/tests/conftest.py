import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

# The tests step the bot driver by hand; a real one running alongside would
# race them.  app.py also detects pytest on its own, so this is belt and braces.
os.environ["BOT_TICKER"] = "off"
