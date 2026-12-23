import tempfile
import subprocess
from test_support import launch,stop

if __name__=='__main__':
    with tempfile.TemporaryDirectory() as state:
        srv, addr = launch(MINIOS_LAB_STATE=state)
        try:
            subprocess.run(['node','check_fd_guide.cjs','http://'+addr.replace('localhost','127.0.0.1')],check=True,timeout=35)
        finally:
            stop(srv)
