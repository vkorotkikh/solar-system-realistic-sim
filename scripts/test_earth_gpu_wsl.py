"""CPU-only checks for the WSL GPU helper. No driver or GPU required."""
import ctypes as c
from pathlib import Path
import runpy
import struct
import unittest
from unittest.mock import Mock, patch

helper = runpy.run_path(str(Path(__file__).with_name('earth-gpu-wsl.py')))
snapshot = helper['snapshot']


class SnapshotTests(unittest.TestCase):
    def setUp(self):
        self.dx = Mock()
        self.load = self.enterContext(patch.object(c, 'CDLL', return_value=self.dx))
        self.dx.D3DKMTEnumAdapters2.side_effect = self.enumerate_adapters
        self.dx.D3DKMTQueryAdapterInfo.side_effect = self.address
        self.dx.D3DKMTQueryStatistics.side_effect = self.statistics

    def enumerate_adapters(self, arg):
        table = c.cast(arg, c.POINTER(helper['Enumeration'])).contents
        table.count = 2
        table.adapters[0] = helper['Adapter'](1, 11, 12)
        table.adapters[1] = helper['Adapter'](2, 13, 14)
        return 0

    def address(self, arg):
        query = c.cast(arg, c.POINTER(helper['Query'])).contents
        self.assertEqual((query.kind, query.size), (6, 12))
        (c.c_uint32 * 3).from_address(query.data)[:] = (0xab, query.handle, 7)
        return 0

    def statistics(self, arg):
        raw = c.cast(arg, c.POINTER(c.c_ubyte * 0x328)).contents
        self.assertEqual(struct.unpack_from('<I', raw, 0)[0], 9)
        self.assertEqual(struct.unpack_from('<Q', raw, 0x10)[0], 123)
        self.assertEqual(struct.unpack_from('<I', raw, 0x320)[0], 0)
        if struct.unpack_from('<II', raw, 4) == (11, 12):
            struct.pack_into('<QQQ', raw, 0x18, 1, 2, 2**34 + 3)
            return 0
        return -1073741811  # STATUS_INVALID_PARAMETER

    def test_usage_offset_and_signed_status(self):
        self.assertEqual(snapshot(123), [
            {'pci': 'ab:01.7', 'luid': '0000000c:0000000b', 'localBytes': 2**34 + 3},
            {'pci': 'ab:02.7', 'luid': '0000000e:0000000d', 'localStatus': '0xc000000d'},
        ])
        self.assertEqual(self.dx.D3DKMTCloseAdapter.call_count, 2)

    def test_address_error_releases_every_handle(self):
        self.dx.D3DKMTQueryAdapterInfo.side_effect = [-1]
        with self.assertRaises(OSError):
            snapshot(123)
        self.assertEqual(self.dx.D3DKMTCloseAdapter.call_count, 2)
        self.dx.D3DKMTQueryStatistics.assert_not_called()

    def test_unsupported_status_never_becomes_zero_usage(self):
        self.dx.D3DKMTQueryStatistics.side_effect = [-1, -1]
        rows = snapshot(123)
        self.assertTrue(all(row['localStatus'] == '0xffffffff' and 'localBytes' not in row for row in rows))

    def test_invalid_pid_rejected_before_loading_dxcore(self):
        for value in (None, 0, -1, 2**31, True, '123'):
            with self.subTest(pid=value), self.assertRaises(ValueError):
                snapshot(value)
        self.load.assert_not_called()

    def test_missing_dxcore(self):
        self.load.side_effect = OSError('missing library')
        with self.assertRaises(OSError):
            snapshot(123)


if __name__ == '__main__':
    unittest.main()
