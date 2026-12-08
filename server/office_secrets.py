"""Read office connector credentials from the current Windows user or process."""

import ctypes
import os
from ctypes import wintypes


class WindowsCredential(ctypes.Structure):
    _fields_ = [
        ("flags", wintypes.DWORD),
        ("kind", wintypes.DWORD),
        ("target", wintypes.LPWSTR),
        ("comment", wintypes.LPWSTR),
        ("last_written", wintypes.FILETIME),
        ("size", wintypes.DWORD),
        ("blob", ctypes.c_void_p),
        ("persist", wintypes.DWORD),
        ("attribute_count", wintypes.DWORD),
        ("attributes", ctypes.c_void_p),
        ("alias", wintypes.LPWSTR),
        ("username", wintypes.LPWSTR),
    ]


_SECRET_CACHE = {}


def _read_windows_credential(name):
    advapi = ctypes.WinDLL("Advapi32.dll")
    credential_pointer = ctypes.POINTER(WindowsCredential)
    read = advapi.CredReadW
    read.argtypes = [wintypes.LPCWSTR, wintypes.DWORD, wintypes.DWORD, ctypes.POINTER(credential_pointer)]
    read.restype = wintypes.BOOL
    free = advapi.CredFree
    free.argtypes = [ctypes.c_void_p]
    free.restype = None

    credential = credential_pointer()
    generic_credential = 1
    if not read(name, generic_credential, 0, ctypes.byref(credential)):
        return ""
    try:
        data = credential.contents
        if not data.blob or not 0 < data.size <= 2560 or data.size % 2:
            return ""
        return ctypes.string_at(data.blob, data.size).decode("utf-16-le").rstrip("\x00").strip()
    except UnicodeDecodeError:
        return ""
    finally:
        free(credential)


def read_secret(name):
    if name in _SECRET_CACHE:
        return _SECRET_CACHE[name]
    value = os.environ.get(name, "").strip()
    if value or os.name != "nt":
        return value
    value = _read_windows_credential(name)
    _SECRET_CACHE[name] = value
    return value
