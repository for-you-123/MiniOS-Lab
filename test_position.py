"""Exercise real state persistence in two isolated local services."""
import json, tempfile, unittest
from pathlib import Path
from test_support import launch, stop
from test_regression import request

class PositionTest(unittest.TestCase):
    def test_position_survives_old_clients_and_restart(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp)/'state.json'
            legacy = dict(completed={'1_1': True}, notes={'fd':dict(t='偏移',u=80)},
                          reviews=[dict(id='1_1',run=90,review=True)])
            path.write_text(json.dumps(legacy))
            one, addr = launch(MINIOS_LAB_STATE=tmp)
            try:
                self.assertEqual(request(addr,'state')['notes'],legacy['notes'])
                def visit(key,ts,kind='lab'):
                    return request(addr,'state',visit=dict(id=key,u=ts,page=kind))['position']['id']
                self.assertEqual(visit('3_3',100),'3_3')
                self.assertEqual(visit('1_1',120),'3_3')
                self.assertEqual(visit('fd',80,'live'),'3_3')
                self.assertEqual(visit('invalid',130),'3_3')
                self.assertEqual(visit('fd',140),'3_3')
                self.assertEqual(visit('process',150,'live'),'process')
                # Step 2 only writes the original three data fields.
                path.write_text(json.dumps(legacy))
            finally:
                stop(one)
            two, addr2 = launch(MINIOS_LAB_STATE=tmp)
            try:
                current = request(addr2,'state')
                self.assertEqual(current.pop('position')['id'],'process')
                self.assertEqual(current,legacy)
            finally:
                stop(two)

if __name__=='__main__':
    unittest.main()
