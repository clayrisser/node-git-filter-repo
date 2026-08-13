# Copyright 2021-2026 Silicon Hills LLC
#
# Licensed under the Apache License, Version 2.0 (the "License");
# you may not use this file except in compliance with the License.
# You may obtain a copy of the License at
#
# http://www.apache.org/licenses/LICENSE-2.0
#
# Unless required by applicable law or agreed to in writing, software
# distributed under the License is distributed on an "AS IS" BASIS,
# WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
# See the License for the specific language governing permissions and
# limitations under the License.

"""Bridge between git-filter-repo's python callbacks and the node host.

git-filter-repo loads this module once per run (it stays in ``sys.modules``)
and calls :func:`callback` for every object it hands to a filter. The node
process owns a unix socket whose path arrives in ``GIT_FILTER_REPO_SOCKET``;
one connection is opened lazily and reused for the whole run.

This module is deliberately a single file with no sibling imports. Earlier
revisions split it across ``socket.py``, ``types.py`` and ``dates.py``, which
shadow standard library modules as soon as their directory is on ``sys.path``.
"""

import json
import os
import socket as _socket

socket_path_env = 'GIT_FILTER_REPO_SOCKET'
delimiter = b'\r\n'
recv_size = 65536


class Bridge:
    """A framed JSON request/response channel over a unix socket."""

    def __init__(self, path=None):
        self.path = path or os.environ.get(socket_path_env)
        if not self.path:
            raise RuntimeError(
                socket_path_env + ' is not set; the node host did not export '
                'the callback socket path'
            )
        self.socket = None
        self.buffer = b''

    def connect(self):
        if self.socket is not None:
            return self.socket
        self.socket = _socket.socket(_socket.AF_UNIX, _socket.SOCK_STREAM)
        self.socket.connect(self.path)
        return self.socket

    def send(self, data):
        self.connect()
        self.socket.sendall(json.dumps(data).encode('utf-8') + delimiter)
        while delimiter not in self.buffer:
            chunk = self.socket.recv(recv_size)
            if not chunk:
                raise RuntimeError('callback socket closed by the node host')
            self.buffer += chunk
        frame, self.buffer = self.buffer.split(delimiter, 1)
        try:
            return json.loads(frame.decode('utf-8'))
        except ValueError:
            return frame.decode('utf-8')

    def run(self, command_name, *args):
        return self.send({command_name: to_jsonable(args)})

    def close(self):
        if self.socket is None:
            return
        try:
            self.socket.close()
        finally:
            self.socket = None
            self.buffer = b''


def to_jsonable(obj, depth=0):
    """Flatten a git-filter-repo object into something json can encode.

    Only scalar attributes are emitted by default. ``depth`` allows one extra
    level of nesting for callers that need it.
    """
    if isinstance(obj, bytes):
        return obj.decode('utf-8', 'surrogateescape')
    if isinstance(obj, (dict, bool, int, float, str)) or obj is None:
        return obj
    if isinstance(obj, (list, tuple)):
        return [to_jsonable(item, depth) for item in obj]
    result = {}
    for key in dir(obj):
        if key.startswith('_'):
            continue
        value = getattr(obj, key)
        if isinstance(value, bytes):
            result[key] = value.decode('utf-8', 'surrogateescape')
        elif isinstance(value, (bool, int, float, str)):
            result[key] = value
        elif depth and isinstance(value, (list, tuple, object)):
            result[key] = to_jsonable(value, depth - 1)
    return result


class TypeConverter:
    """Coerce a value coming back from node into the attribute's python type."""

    def to(self, target_type, value):
        name = 'to_' + getattr(target_type, '__name__', '')
        if not hasattr(self, name):
            return value
        return getattr(self, name)(value)

    def to_bytes(self, value):
        if isinstance(value, bytes):
            return value
        return str(value).encode('utf-8', 'surrogateescape')

    def to_int(self, value):
        return int(value)

    def to_float(self, value):
        return float(value)

    def to_bool(self, value):
        return bool(value)

    def to_str(self, value):
        if isinstance(value, bytes):
            return value.decode('utf-8', 'surrogateescape')
        return str(value)


def merge(obj, value):
    """Apply node's response back onto the object git-filter-repo handed us.

    Scalar callbacks (message, name, email, filename, refname) get a replacement
    value; object callbacks (commit, tag, reset) get a dict of attributes to
    set. Returning ``None`` from node means "leave it alone".
    """
    if value is None:
        return obj
    converter = TypeConverter()
    if isinstance(value, dict) and not isinstance(obj, (bytes, str)):
        for key, new_value in value.items():
            if not hasattr(obj, key):
                continue
            old_value = getattr(obj, key)
            if type(old_value) is not type(new_value):
                new_value = converter.to(type(old_value), new_value)
            if old_value == new_value:
                continue
            setattr(obj, key, new_value)
        return obj
    if type(obj) is not type(value):
        return converter.to(type(obj), value)
    return value


_bridge = None


def get_bridge():
    global _bridge
    if _bridge is None:
        _bridge = Bridge()
    return _bridge


def callback(name, data):
    """Round-trip ``data`` through the node host and merge the response."""
    return merge(data, get_bridge().run(name + 'Callback', data))
