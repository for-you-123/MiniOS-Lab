"""Run Node DOM integration against an isolated real HTTP service."""
import tempfile
import subprocess
from test_support import launch, stop

if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as tmp:
        p, addr = launch(MINIOS_LAB_STATE=tmp)
        try:
            subprocess.run(["node", "check_course.cjs","http://"+addr.replace("localhost","127.0.0.1")],
                           timeout=35,check=True)
        finally:
            stop(p)
