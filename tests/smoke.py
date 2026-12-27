"""Run the real stdio service against an empty temporary library. No game account needed."""
import base64
import json
from pathlib import Path
import subprocess
import tempfile
import unittest

APP = Path(__file__).resolve().parents[1] / 'build'


def run(db, op, **args):
    payload = json.dumps({'id': 1, 'op': op, 'args': args}) + '\n'
    response = subprocess.run(
        [str(APP / 'runtime/python.exe'), '-I', '-B', '-X', 'utf8',
         str(APP / 'engine/main.py'), str(db)],
        input=payload.encode(), cwd=APP, capture_output=True, timeout=45, check=True)
    return json.loads(response.stdout)


def rpc(db, op, **args):
    reply = run(db, op, **args)
    if not reply['ok']:
        raise AssertionError(reply['error'])
    return reply['value']


class DesktopService(unittest.TestCase):
    def test_history_and_backup(self):
        player = dict(participantId=1, championId=103, teamPosition='MIDDLE', teamId=100,
                      win=True, kills=7, deaths=2, assists=12, item0=3009, item1=6657,
                      perks={'statPerks': dict(offense=5007, flex=5010, defense=5001)})
        match = dict(info=dict(gameId=42, platformId='TEST', queueId=440, gameDuration=1200,
                               participants=[player]), metadata={'matchId': 'TEST_42'})
        frames = [dict(timestamp=i * 60000, events=[]) for i in range(21)]
        for minute, pid, item in [(2, 2, 3009), (10, 1, 6657), (12, 1, 3009)]:
            frames[minute]['events'].append(dict(participantId=pid, type='ITEM_PURCHASED',
                                                  itemId=item, timestamp=minute * 60000))
        timeline = dict(metadata=match['metadata'], info=dict(frames=frames))
        with tempfile.TemporaryDirectory() as tmp:
            lib = Path(tmp) / 'library'
            self.assertEqual(rpc(lib, 'list'), [])
            source = json.dumps([timeline, match])
            row = rpc(lib, 'json', text=source)[0]['rows'][0]
            self.assertEqual((row['champ'], row['mode'], row['role']), ('103', '灵活排位', '中路'))
            self.assertEqual(row['shards'], ['5007', '5010', '5001'])
            self.assertEqual([event['id'] for event in row['build']], ['6657', '3009'])
            self.assertEqual(row['shoeOrder'], 'after')
            self.assertEqual(rpc(lib, 'save', rows=[row, row])['added'], 1)
            record, = rpc(lib, 'list')
            rpc(lib, 'include', ids=[record['uid']], enabled=False)
            self.assertFalse(rpc(lib, 'list')[0]['included'])
            self.assertIn('阿狸', rpc(lib, 'csv'))
            backup = json.dumps(rpc(lib, 'backup'))
            other = Path(tmp) / 'other'
            self.assertEqual(rpc(other, 'restore', text=backup)['added'], 1)
            self.assertEqual(rpc(other, 'restore', text=backup)['skipped'], 1)
            self.assertEqual(rpc(other, 'list')[0]['build'], row['build'])
            self.assertFalse(run(other, 'save', rows=[dict(row, k=-1)])['ok'])
            self.assertEqual(len(rpc(other, 'list')), 1)

    def test_local_ocr_assets(self):
        icons = (APP / 'web/icons.png').read_bytes()
        self.assertTrue(icons.startswith(b'\x89PNG'))
        with tempfile.TemporaryDirectory() as tmp:
            # Malformed input should not add records.
            self.assertFalse(run(tmp, 'analyze', data=base64.b64encode(b'invalid').decode())['ok'])
            self.assertEqual(rpc(tmp, 'list'), [])
        subprocess.run([str(APP / 'runtime/python.exe'), '-I', '-B', '-c',
            "import cv2, numpy, onnxruntime, vision; from pathlib import Path; "
            "models=list(Path('models').glob('*.onnx')); assert len(models)==2; "
            "[onnxruntime.InferenceSession(str(m),providers=['CPUExecutionProvider']) for m in models]"],
            cwd=APP, check=True, timeout=50)


if __name__ == '__main__':
    unittest.main()
