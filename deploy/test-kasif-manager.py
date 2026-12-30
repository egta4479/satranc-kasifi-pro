import importlib.util
import pathlib
import tempfile
import unittest
from unittest.mock import patch
import os
spec=importlib.util.spec_from_file_location('manager',pathlib.Path(__file__).with_name('kasif-manager.py'))
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)

class ManagerTests(unittest.TestCase):
    def test_domain_reject_injection(self):
        self.assertEqual(m.domain('Chess.Example.COM.'),'chess.example.com')
        for invalid in ['http://example.com','example.com\nreverse_proxy evil','a;evil.com','localhost','../test.com']:
            with self.assertRaises(ValueError): m.domain(invalid)
    def test_public_ip(self):
        self.assertEqual(m.public_ip('8.8.8.8'),'8.8.8.8')
        for bad in ['127.0.0.1','192.168.1.1','100.64.0.1','224.0.0.1','::1']:
            with self.assertRaises(ValueError): m.public_ip(bad)
    def test_private_write_no_overwrite(self):
        with tempfile.TemporaryDirectory() as d:
            p=pathlib.Path(d)/'private';m.private_write(p,'x')
            self.assertEqual(p.stat().st_mode&0o777,0o600)
            with self.assertRaises(FileExistsError): m.private_write(p,'y')
            self.assertEqual(p.read_text(),'x')
            m.private_write(p,'z',replace=True);self.assertEqual(p.read_text(),'z')
    def test_compose_order(self):
        s={'project':'abc','env':['one','two'],'files':['base','overlay']}
        self.assertEqual(m.compose_args(s)[-8:],['--env-file','one','--env-file','two','-f','base','-f','overlay'])
    def test_compose_env_isolated(self):
        s={'project':'abc','env':['one'],'files':['base']}
        with patch.dict(os.environ,{'DB_PASSWORD':'wrong','COMPOSE_FILE':'wrong'}),patch.object(m,'run') as run:
            m.compose(s,'config','--quiet')
            self.assertNotIn('DB_PASSWORD',run.call_args.kwargs['env'])
            self.assertNotIn('COMPOSE_FILE',run.call_args.kwargs['env'])
    def test_restore_requires_confirmation(self):
        with self.assertRaisesRegex(RuntimeError,'--yes'): m.restore({},'/no/such/dir',False)
    def test_restore_rejects_corrupt_backup(self):
        with tempfile.TemporaryDirectory() as d:
            p=pathlib.Path(d);(p/'database.dump').write_bytes(b'bad');(p/'manifest.json').write_text('{"version":1,"sha256":{"database.dump":"bad"}}')
            with self.assertRaisesRegex(RuntimeError,'bütünlüğü'): m.restore({},d,True)
    def test_existing_install_refuses(self):
        with tempfile.TemporaryDirectory() as d,patch.object(m,'STATE',pathlib.Path(d)):
            m.state_file().write_text('{}')
            with self.assertRaisesRegex(RuntimeError,'zaten var'): m.install(None)
    def test_dirty_update_refuses_before_backup(self):
        with patch.object(m,'run',return_value=b' M file'),patch.object(m,'backup') as backup:
            with self.assertRaisesRegex(RuntimeError,'yerel değişiklik'): m.update({})
            backup.assert_not_called()

    def test_failed_staged_restore_never_renames_live_db(self):
        with tempfile.TemporaryDirectory() as d:
            dump=pathlib.Path(d)/'db';dump.write_bytes(b'data')
            with patch.object(m,'psql') as sql,patch.object(m,'compose',side_effect=RuntimeError('bad dump')):
                with self.assertRaises(RuntimeError): m.replace_database({},dump)
                self.assertEqual(sql.call_count,1)
                self.assertTrue(sql.call_args.args[1].startswith('CREATE DATABASE kasif_restore_'))
    def test_staged_restore_preserves_old_database(self):
        with tempfile.TemporaryDirectory() as d:
            dump=pathlib.Path(d)/'db';dump.write_bytes(b'data')
            with patch.object(m,'psql') as sql,patch.object(m,'compose'):
                m.replace_database({},dump)
                queries=[c.args[1] for c in sql.call_args_list]
                self.assertEqual(len(queries),3)
                self.assertTrue(queries[1].startswith('ALTER DATABASE kasif RENAME TO kasif_before_'))
                self.assertTrue(queries[2].endswith('RENAME TO kasif'))
    def test_failed_swap_restores_original_name(self):
        with tempfile.TemporaryDirectory() as d:
            dump=pathlib.Path(d)/'db';dump.write_bytes(b'data')
            with patch.object(m,'psql',side_effect=[None,None,RuntimeError('swap failed'),None]) as sql,patch.object(m,'compose'):
                with self.assertRaises(RuntimeError): m.replace_database({},dump)
                self.assertTrue(sql.call_args.args[1].startswith('ALTER DATABASE kasif_before_'))
                self.assertTrue(sql.call_args.args[1].endswith('RENAME TO kasif'))
    def test_rollback_requires_confirmation(self):
        with self.assertRaisesRegex(RuntimeError,'--yes'): m.rollback({},'/nothing',False)

if __name__=='__main__': unittest.main()
