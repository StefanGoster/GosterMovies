"""Return a metric-free depth field for terrain meshing. Reads RGB tensors only."""
import hashlib
from pathlib import Path
import sys
import numpy as np
import onnxruntime as ort

CHECKSUM = "afb6a5c28f3b6bf1618c6e43f02073ef9dfdc70e937502d51603e57b0a1df10c"


def depth(model, width, height):
    if any(n < 14 or n > 1372 or n % 14 for n in (width, height)):
        raise ValueError("Expected a bounded grid of 14-pixel patches")
    path = Path(model)
    if path.stat().st_size > 120_000_000 or hashlib.sha256(path.read_bytes()).hexdigest() != CHECKSUM:
        raise ValueError("Unexpected depth model")
    rgb = np.frombuffer(sys.stdin.buffer.read(width * height * 3 + 1), dtype=np.uint8)
    rgb = rgb.reshape((height, width, 3)).astype(np.float32) / 255
    rgb -= np.array([.485, .456, .406], dtype=np.float32)
    rgb /= np.array([.229, .224, .225], dtype=np.float32)
    tensor = np.ascontiguousarray(rgb.transpose((2, 0, 1))[None])
    opts = ort.SessionOptions()
    opts.intra_op_num_threads = 3
    opts.inter_op_num_threads = 1
    model = ort.InferenceSession(str(path), opts, providers=['CPUExecutionProvider'])
    values = model.run(['predicted_depth'], {'pixel_values': tensor})[0].reshape(height, width)
    if not np.isfinite(values).all() or np.ptp(values) < 1e-5:
        raise ValueError("Invalid elevation field")
    sys.stdout.buffer.write(values.astype('<f4').tobytes())


if __name__ == '__main__':
    depth(sys.argv[1], int(sys.argv[2]), int(sys.argv[3]))
