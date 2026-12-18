"""Read one WSL GPU process's local-memory usage on each DXCore adapter.

The WSL ABI and the Windows SDK define the query layout and result respectively.
https://github.com/microsoft/WSL2-Linux-Kernel/blob/linux-msft-wsl-6.6.y/include/uapi/misc/d3dkmthk.h#L1468-L1495
https://github.com/microsoft/win32metadata/blob/main/generation/WinSDK/RecompiledIdlHeaders/shared/d3dkmthk.h#L3864-L3870
"""
import ctypes as c
import json
import sys

U32, U64 = c.c_uint32, c.c_uint64


class Adapter(c.Structure):
    _fields_ = [('handle', U32), ('low', U32), ('high', U32), ('sources', U32), ('preferred', U32)]


class Enumeration(c.Structure):
    _fields_ = [('count', U32), ('adapters', c.POINTER(Adapter))]


class Query(c.Structure):
    _fields_ = [('handle', U32), ('kind', U32), ('data', c.c_void_p), ('size', U32)]


class Statistics(c.Structure):
    # PROCESS_SEGMENT_GROUP_INFORMATION starts with UINT64 Budget, Requested, Usage.
    # Usage is at result + 0x10, or +0x28 from the start of the query.
    _fields_ = [('kind', U32), ('low', U32), ('high', U32), ('pid', U64),
                ('result', U64 * (0x308 // 8)), ('group', U32)]


def status(code):
    return f'0x{code & 0xffffffff:08x}'


def measure(dx, adapter, pid):
    address = (U32 * 3)(-1, -1, -1)
    query = Query(adapter.handle, 6, c.addressof(address), c.sizeof(address))  # KMTQAITYPE_ADAPTERADDRESS
    rc = dx.D3DKMTQueryAdapterInfo(c.byref(query))
    bus, device, function = address
    if rc or bus > 255 or device > 31 or function > 7:
        raise OSError('Invalid PCI address from DXCore, status ' + status(rc))
    row = {'pci': f'{bus:02x}:{device:02x}.{function:x}', 'luid': f'{adapter.high:08x}:{adapter.low:08x}'}
    # D3DKMT_QUERYSTATISTICS_PROCESS_SEGMENT_GROUP, D3DKMT_MEMORY_SEGMENT_GROUP_LOCAL.
    stats = Statistics(9, adapter.low, adapter.high, pid, group=0)
    rc = dx.D3DKMTQueryStatistics(c.byref(stats))
    if rc:
        row['localStatus'] = status(rc)
    else:
        row['localBytes'] = stats.result[2]
    return row


def snapshot(pid):
    if type(pid) is not int or not 0 < pid < 2**31:
        raise ValueError('Expected a positive GPU process ID')
    if (sys.byteorder != 'little' or c.sizeof(Enumeration) != 16 or c.sizeof(Query) != 24
            or c.sizeof(Statistics) != 0x328 or Statistics.result.offset != 0x18
            or Statistics.group.offset != 0x320):
        raise OSError('Unsupported WSL query ABI')
    dx = c.CDLL('/usr/lib/wsl/lib/libdxcore.so')
    close = dx.D3DKMTCloseAdapter
    adapters = (Adapter * 64)()
    table = Enumeration(len(adapters), adapters)
    rc = dx.D3DKMTEnumAdapters2(c.byref(table))
    if rc or not 0 < table.count <= len(adapters):
        raise OSError('DXCore adapter enumeration failed, status ' + status(rc))
    cards = adapters[:table.count]
    try:
        rows = [measure(dx, card, pid) for card in cards]
        if any(len({row[key] for row in rows}) != len(cards) for key in ('pci', 'luid')):
            raise OSError('Non-unique adapter identity')
        return rows
    finally:
        for card in cards:
            close(c.byref(U32(card.handle)))


if __name__ == '__main__':
    if len(sys.argv) != 2 or not sys.argv[1].isascii() or not sys.argv[1].isdecimal():
        sys.exit('Usage: python3 earth-gpu-wsl.py GPU_PID')
    try:
        print(json.dumps(snapshot(int(sys.argv[1]))))
    except (OSError, AttributeError, ValueError) as error:
        sys.exit(str(error))
