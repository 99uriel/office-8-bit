import json
import os
import subprocess
import tempfile
import time
from contextlib import contextmanager


class RequestError(Exception):
    def __init__(self, status, message):
        super().__init__(message)
        self.status = status


def reject_json_constant(value):
    raise ValueError(f"Constante JSON inválida: {value}.")


def read_config_snapshot(path, validate):
    for attempt in range(5):
        try:
            with open(path, "rb") as source:
                data = source.read()
            config = json.loads(data.decode("utf-8-sig"), parse_constant=reject_json_constant)
            validate(config)
            return config, data
        except PermissionError:
            if attempt == 4:
                raise RequestError(503, "El archivo está ocupado temporalmente.")
            time.sleep(0.05)


def read_config(path, validate):
    return read_config_snapshot(path, validate)[0]


def read_recoverable_config(path, validate):
    try:
        return read_config(path, validate)
    except (FileNotFoundError, ValueError) as error:
        try:
            return read_config(f"{path}.bak", validate)
        except FileNotFoundError:
            raise error from None


@contextmanager
def exclusive_lock(path):
    fd = acquire_lock(path)
    try:
        yield
    finally:
        try:
            os.close(fd)
        finally:
            try:
                os.remove(path)
            except FileNotFoundError:
                pass


def acquire_lock(path, timeout=5.0):
    deadline = time.monotonic() + timeout
    while True:
        try:
            return os.open(path, os.O_CREAT | os.O_EXCL | os.O_RDWR)
        except FileExistsError:
            if time.monotonic() >= deadline:
                raise RequestError(423, "El estado está bloqueado por otra actualización.")
            time.sleep(0.05)


def replace_file(temp_path, destination):
    if os.name != "nt" or not os.path.exists(destination):
        os.replace(temp_path, destination)
        return

    # Usa la misma operación de Windows que el protocolo del README.
    powershell = os.path.join(
        os.environ["SystemRoot"], "System32", "WindowsPowerShell", "v1.0", "powershell.exe"
    )
    paths = {
        **os.environ,
        "NANCY_STATE_TEMP": temp_path,
        "NANCY_STATE_MASTER": destination,
    }
    subprocess.run(
        [
            powershell,
            "-NoProfile",
            "-NonInteractive",
            "-Command",
            "$ErrorActionPreference = 'Stop'; "
            "[System.IO.File]::Replace($env:NANCY_STATE_TEMP, "
            "$env:NANCY_STATE_MASTER, [NullString]::Value)",
        ],
        env=paths,
        capture_output=True,
        check=True,
        creationflags=subprocess.CREATE_NO_WINDOW,
    )


def write_atomic(data, destination):
    folder = os.path.dirname(destination)
    fd, temp_path = tempfile.mkstemp(dir=folder, prefix="state_", suffix=".tmp")
    try:
        with os.fdopen(fd, "wb") as output:
            output.write(data)
            output.flush()
            os.fsync(output.fileno())
        replace_file(temp_path, destination)
    finally:
        if os.path.exists(temp_path):
            os.remove(temp_path)


def write_config(config, path, validate):
    data = (json.dumps(config, indent=2, ensure_ascii=False, allow_nan=False) + "\n").encode("utf-8")
    try:
        _, previous = read_config_snapshot(path, validate)
    except (FileNotFoundError, ValueError):
        pass
    else:
        write_atomic(previous, f"{path}.bak")
    write_atomic(data, path)
