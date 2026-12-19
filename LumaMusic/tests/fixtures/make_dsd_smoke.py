"""Generate tiny stereo DSD64 fixtures from a synthetic, audible sine wave.

No recorded or third-party audio is included. The two containers encode the same
one-bit stream (different bit order and interleaving).
"""
import math
import pathlib
import struct
import sys

RATE = 2822400
BLOCK = 4096
CHANNEL_BYTES = BLOCK * 16


def dsd_channel():
    result = bytearray(CHANNEL_BYTES)
    accumulated = 0.0
    for i in range(CHANNEL_BYTES * 8):
        accumulated += 0.35 * math.sin(2 * math.pi * 997 * i / RATE)
        bit = accumulated >= 0
        accumulated -= 1 if bit else -1
        result[i // 8] |= int(bit) << (7 - i % 8)
    return result


def dff_chunk(name, payload):
    return name + struct.pack(">Q", len(payload)) + payload + bytes(len(payload) % 2)


def main(destination):
    destination.mkdir(parents=True, exist_ok=True)
    msb = dsd_channel()
    reverse = bytes(int(f"{i:08b}"[::-1], 2) for i in range(256))
    lsb = msb.translate(reverse)
    planar = b"".join(
        lsb[i : i + BLOCK] * 2 for i in range(0, CHANNEL_BYTES, BLOCK)
    )
    fmt = struct.pack("<4sQ6IQ2I", b"fmt ", 52, 1, 0, 2, 2, RATE, 1, CHANNEL_BYTES * 8, BLOCK, 0)
    data = struct.pack("<4sQ", b"data", 12 + len(planar)) + planar
    dsf = struct.pack("<4sQQQ", b"DSD ", 28, 28 + len(fmt) + len(data), 0) + fmt + data
    (destination / "smoke.dsf").write_bytes(dsf)

    interleaved = bytearray(2 * CHANNEL_BYTES)
    interleaved[::2] = msb
    interleaved[1::2] = msb
    prop = b"SND " + b"".join(
        (
            dff_chunk(b"FS  ", struct.pack(">I", RATE)),
            dff_chunk(b"CHNL", struct.pack(">H", 2) + b"SLFTSRGT"),
            dff_chunk(b"CMPR", b"DSD " + bytes([3]) + b"DSD"),
        )
    )
    dff = (
        b"DSD "
        + dff_chunk(b"FVER", struct.pack(">I", 0x01050000))
        + dff_chunk(b"PROP", prop)
        + dff_chunk(b"DSD ", bytes(interleaved))
    )
    (destination / "smoke.dff").write_bytes(dff_chunk(b"FRM8", dff))


if __name__ == "__main__":
    main(pathlib.Path(sys.argv[1]))
