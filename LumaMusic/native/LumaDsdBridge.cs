using System;
using System.Collections.Generic;
using System.ComponentModel;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;
using NAudio.CoreAudioApi;
using NAudio.Wave;
using NAudio.Wave.SampleProviders;

// JSON DTO fields are assigned by JavaScriptSerializer rather than in C# code.
#pragma warning disable 0649

namespace LumaDsdBridge
{
    internal sealed class DsdInfo
    {
        public string Kind;
        public int Channels;
        public int SampleRate;
        public long SampleCount;
        public int BlockSize;
        public bool LsbFirst;
        public long DataOffset;
        public long DataSize;
        public bool Interleaved;

        public int DsdRate
        {
            get { return SampleRate / 44100; }
        }

        public int DopRate
        {
            get { return SampleRate / 16; }
        }

        public double Duration
        {
            get { return SampleRate > 0 ? (double)SampleCount / SampleRate : 0; }
        }
    }

    internal static class DsdReader
    {
        public static DsdInfo Open(string fileName)
        {
            using (FileStream stream = File.Open(fileName, FileMode.Open, FileAccess.Read, FileShare.Read))
            using (BinaryReader reader = new BinaryReader(stream, Encoding.ASCII))
            {
                string signature = Encoding.ASCII.GetString(reader.ReadBytes(4));
                stream.Position = 0;
                if (signature == "DSD ") return ReadDsf(reader);
                if (signature == "FRM") throw new InvalidDataException("DFF 文件头不完整");
                if (signature == "FRM8") return ReadDff(reader);
                throw new InvalidDataException("仅支持未压缩的 DSF / DFF 文件");
            }
        }

        private static DsdInfo ReadDsf(BinaryReader reader)
        {
            FileStream stream = (FileStream)reader.BaseStream;
            if (ReadAscii(reader, 4) != "DSD ") throw new InvalidDataException("无效的 DSF 文件");
            long headerSize = reader.ReadInt64();
            long fileSize = reader.ReadInt64();
            reader.ReadInt64();
            if (headerSize != 28 || fileSize > stream.Length) throw new InvalidDataException("DSF 文件头损坏");
            if (ReadAscii(reader, 4) != "fmt ") throw new InvalidDataException("DSF 缺少格式信息");
            long formatSize = reader.ReadInt64();
            int version = reader.ReadInt32();
            int formatId = reader.ReadInt32();
            reader.ReadInt32();
            int channels = reader.ReadInt32();
            int sampleRate = reader.ReadInt32();
            int bitsPerSample = reader.ReadInt32();
            long sampleCount = reader.ReadInt64();
            int blockSize = reader.ReadInt32();
            reader.ReadInt32();
            if (formatSize != 52 || version != 1 || formatId != 0 || channels < 1 || channels > 8)
                throw new InvalidDataException("不支持的 DSF 格式");
            if (bitsPerSample != 1 && bitsPerSample != 8) throw new InvalidDataException("未知的 DSF 位序");
            if (ReadAscii(reader, 4) != "data") throw new InvalidDataException("DSF 缺少音频数据");
            long dataChunkSize = reader.ReadInt64();
            return new DsdInfo {
                Kind = "DSF", Channels = channels, SampleRate = sampleRate, SampleCount = sampleCount,
                BlockSize = blockSize, LsbFirst = bitsPerSample == 1, DataOffset = stream.Position,
                DataSize = Math.Max(0, dataChunkSize - 12), Interleaved = false
            };
        }

        private static DsdInfo ReadDff(BinaryReader reader)
        {
            DsdInfo info = new DsdInfo { Kind = "DFF", LsbFirst = false, Interleaved = true };
            string compression = "";
            ScanDffChunks(reader, reader.BaseStream.Length, info, ref compression);
            if (info.DataOffset <= 0 || info.DataSize <= 0 || info.SampleRate <= 0 || info.Channels <= 0)
                throw new InvalidDataException("DFF 缺少必要的音频信息");
            if (compression.Length > 0 && compression != "DSD ")
                throw new InvalidDataException("暂不支持 DST 压缩的 DFF 文件");
            info.SampleCount = (info.DataSize / info.Channels) * 8;
            return info;
        }

        private static void ScanDffChunks(BinaryReader reader, long end, DsdInfo info, ref string compression)
        {
            Stream stream = reader.BaseStream;
            while (stream.Position + 12 <= end)
            {
                string id = ReadAscii(reader, 4);
                long size = ReadInt64BigEndian(reader);
                long start = stream.Position;
                long chunkEnd = Math.Min(end, start + size);
                if (size < 0 || chunkEnd < start) throw new InvalidDataException("DFF 区块长度无效");
                if (id == "FRM8" || id == "PROP")
                {
                    if (stream.Position + 4 > chunkEnd) throw new InvalidDataException("DFF 容器损坏");
                    reader.ReadBytes(4);
                    ScanDffChunks(reader, chunkEnd, info, ref compression);
                }
                else if (id == "FS  " && size >= 4)
                {
                    info.SampleRate = ReadInt32BigEndian(reader);
                }
                else if (id == "CHNL" && size >= 2)
                {
                    info.Channels = ReadInt16BigEndian(reader);
                }
                else if (id == "CMPR" && size >= 4)
                {
                    compression = ReadAscii(reader, 4);
                }
                else if (id == "DSD ")
                {
                    info.DataOffset = start;
                    info.DataSize = size;
                }
                stream.Position = Math.Min(end, start + size + (size & 1));
            }
        }

        private static string ReadAscii(BinaryReader reader, int count)
        {
            byte[] value = reader.ReadBytes(count);
            if (value.Length != count) throw new EndOfStreamException();
            return Encoding.ASCII.GetString(value);
        }

        private static int ReadInt16BigEndian(BinaryReader reader)
        {
            byte[] b = reader.ReadBytes(2);
            if (b.Length != 2) throw new EndOfStreamException();
            return (b[0] << 8) | b[1];
        }

        private static int ReadInt32BigEndian(BinaryReader reader)
        {
            byte[] b = reader.ReadBytes(4);
            if (b.Length != 4) throw new EndOfStreamException();
            return (b[0] << 24) | (b[1] << 16) | (b[2] << 8) | b[3];
        }

        private static long ReadInt64BigEndian(BinaryReader reader)
        {
            byte[] b = reader.ReadBytes(8);
            if (b.Length != 8) throw new EndOfStreamException();
            ulong value = 0;
            for (int i = 0; i < 8; i++) value = (value << 8) | b[i];
            if (value > long.MaxValue) throw new InvalidDataException("DFF 区块过大");
            return (long)value;
        }
    }

    internal sealed class DopWaveProvider : IWaveProvider, IDisposable
    {
        private readonly object sync = new object();
        private readonly FileStream stream;
        private readonly DsdInfo info;
        private readonly int wordBytes;
        private readonly WaveFormat waveFormat;
        private byte[] dsfBlock;
        private int dsfIndex;
        private int dsfValidPerChannel;
        private long dsdBytesDelivered;
        private byte marker = 0x05;
        private bool ended;

        public DopWaveProvider(string fileName, DsdInfo info, int wordBytes, bool extensible)
        {
            this.info = info;
            this.wordBytes = wordBytes;
            stream = File.Open(fileName, FileMode.Open, FileAccess.Read, FileShare.Read);
            waveFormat = extensible
                ? (WaveFormat)new WaveFormatExtensible(info.DopRate, wordBytes * 8, info.Channels)
                : WaveFormat.CreateCustomFormat(WaveFormatEncoding.Pcm, info.DopRate, info.Channels,
                    info.DopRate * info.Channels * wordBytes, info.Channels * wordBytes, wordBytes * 8);
            if (!info.Interleaved) dsfBlock = new byte[info.BlockSize * info.Channels];
            Seek(0);
        }

        public WaveFormat WaveFormat { get { return waveFormat; } }
        public DsdInfo Info { get { return info; } }
        public bool Ended { get { lock (sync) return ended; } }
        public double PositionSeconds { get { lock (sync) return (double)dsdBytesDelivered * 8 / info.SampleRate; } }

        public int Read(byte[] buffer, int offset, int count)
        {
            lock (sync)
            {
                int frameSize = wordBytes * info.Channels;
                int written = 0;
                while (count - written >= frameSize && !ended)
                {
                    if (!WriteFrame(buffer, offset + written)) { ended = true; break; }
                    written += frameSize;
                }
                return written;
            }
        }

        public void Seek(double seconds)
        {
            lock (sync)
            {
                long target = (long)(Math.Max(0, Math.Min(seconds, info.Duration)) * info.SampleRate / 8);
                target &= ~1L;
                long maxBytes = (info.SampleCount + 7) / 8;
                if (target > maxBytes) target = maxBytes & ~1L;
                marker = 0x05;
                ended = false;
                dsdBytesDelivered = target;
                if (info.Interleaved)
                {
                    stream.Position = info.DataOffset + target * info.Channels;
                }
                else
                {
                    long group = target / info.BlockSize;
                    dsfIndex = (int)(target % info.BlockSize);
                    stream.Position = info.DataOffset + group * info.BlockSize * info.Channels;
                    dsfValidPerChannel = 0;
                    LoadDsfBlock();
                }
            }
        }

        private bool WriteFrame(byte[] output, int offset)
        {
            long totalBytes = (info.SampleCount + 7) / 8;
            if (dsdBytesDelivered + 1 >= totalBytes) return false;
            if (info.Interleaved)
            {
                byte[] pair = new byte[info.Channels * 2];
                int got = stream.Read(pair, 0, pair.Length);
                if (got != pair.Length) return false;
                for (int ch = 0; ch < info.Channels; ch++)
                    WriteWord(output, offset + ch * wordBytes, pair[info.Channels + ch], pair[ch]);
            }
            else
            {
                if (dsfValidPerChannel == 0 || dsfIndex + 1 >= dsfValidPerChannel)
                {
                    if (dsfValidPerChannel > 0) dsfIndex = 0;
                    if (!LoadDsfBlock()) return false;
                }
                for (int ch = 0; ch < info.Channels; ch++)
                {
                    int baseIndex = ch * info.BlockSize + dsfIndex;
                    byte first = dsfBlock[baseIndex];
                    byte second = dsfBlock[baseIndex + 1];
                    if (info.LsbFirst) { first = Reverse(first); second = Reverse(second); }
                    WriteWord(output, offset + ch * wordBytes, second, first);
                }
                dsfIndex += 2;
            }
            dsdBytesDelivered += 2;
            marker ^= 0xff;
            return true;
        }

        private bool LoadDsfBlock()
        {
            int got = 0;
            while (got < dsfBlock.Length)
            {
                int read = stream.Read(dsfBlock, got, dsfBlock.Length - got);
                if (read <= 0) break;
                got += read;
            }
            dsfValidPerChannel = got / info.Channels;
            return dsfValidPerChannel >= 2 && dsfIndex + 1 < dsfValidPerChannel;
        }

        private void WriteWord(byte[] output, int offset, byte lowPayload, byte highPayload)
        {
            if (wordBytes == 3)
            {
                output[offset] = lowPayload;
                output[offset + 1] = highPayload;
                output[offset + 2] = marker;
            }
            else
            {
                output[offset] = 0;
                output[offset + 1] = lowPayload;
                output[offset + 2] = highPayload;
                output[offset + 3] = marker;
            }
        }

        private static byte Reverse(byte value)
        {
            value = (byte)(((value & 0xF0) >> 4) | ((value & 0x0F) << 4));
            value = (byte)(((value & 0xCC) >> 2) | ((value & 0x33) << 2));
            return (byte)(((value & 0xAA) >> 1) | ((value & 0x55) << 1));
        }

        public void Dispose() { stream.Dispose(); }
    }

    internal static class Json
    {
        public static string Quote(string value)
        {
            if (value == null) return "null";
            StringBuilder result = new StringBuilder("\"");
            foreach (char c in value)
            {
                switch (c)
                {
                    case '\\': result.Append("\\\\"); break;
                    case '"': result.Append("\\\""); break;
                    case '\n': result.Append("\\n"); break;
                    case '\r': result.Append("\\r"); break;
                    case '\t': result.Append("\\t"); break;
                    default:
                        if (c < 32) result.Append("\\u" + ((int)c).ToString("x4")); else result.Append(c);
                        break;
                }
            }
            return result.Append('"').ToString();
        }
    }

    internal sealed class NativeTransitionCurves
    {
        public double[] fadeOut;
        public double[] fadeIn;
        public double[] playbackRate;
        public double[] outgoingPlaybackRate;
    }

    internal sealed class NativeTransitionLimiter
    {
        public double thresholdDb;
        public double ratio;
        public double kneeDb;
        public double attackSeconds;
        public double releaseSeconds;
    }

    internal sealed class NativeRateEnvelope
    {
        public double enter;
        public double settle;
        public double correction;
    }

    internal sealed class NativePitchPreservation
    {
        public bool enabled = true;
        public bool required;
        public string mode;
    }

    internal sealed class NativeTransitionRequest
    {
        public string requestId;
        public int recipeVersion;
        public int executorContractVersion;
        public string incomingId;
        public string incomingPath;
        public string kind;
        public double startAt;
        public double duration;
        public double incomingDelay;
        public double incomingDuration;
        public double introOffset;
        public double playbackRate;
        public double outgoingPlaybackRate = 1;
        public double maxPlaybackRateShift;
        public NativeRateEnvelope rateEnvelope;
        public NativeTransitionCurves curves;
        public NativeTransitionLimiter limiter;
        public NativePitchPreservation pitchPreservation;
    }

    internal sealed class StereoFoldDownSampleProvider : ISampleProvider
    {
        private readonly ISampleProvider source;
        private readonly int sourceChannels;
        private float[] sourceBuffer = new float[0];
        private readonly WaveFormat waveFormat;

        public StereoFoldDownSampleProvider(ISampleProvider source)
        {
            this.source = source;
            sourceChannels = source.WaveFormat.Channels;
            if (sourceChannels < 2) throw new ArgumentException("Stereo fold-down requires at least two channels");
            waveFormat = WaveFormat.CreateIeeeFloatWaveFormat(source.WaveFormat.SampleRate, 2);
        }

        public WaveFormat WaveFormat { get { return waveFormat; } }

        public int Read(float[] buffer, int offset, int count)
        {
            int framesRequested = count / 2;
            int sourceSamplesRequested = framesRequested * sourceChannels;
            if (sourceBuffer.Length < sourceSamplesRequested) sourceBuffer = new float[sourceSamplesRequested];
            int sourceSamples = source.Read(sourceBuffer, 0, sourceSamplesRequested);
            int frames = sourceSamples / sourceChannels;
            for (int frame = 0; frame < frames; frame++)
            {
                int sourceOffset = frame * sourceChannels;
                double left = sourceBuffer[sourceOffset];
                double right = sourceBuffer[sourceOffset + 1];
                double leftWeight = 1, rightWeight = 1;
                for (int channel = 2; channel < sourceChannels; channel++)
                {
                    float value = sourceBuffer[sourceOffset + channel];
                    if (channel == 2) { left += value * 0.707; right += value * 0.707; leftWeight += 0.707; rightWeight += 0.707; }
                    else if ((channel & 1) == 1) { left += value * 0.5; leftWeight += 0.5; }
                    else { right += value * 0.5; rightWeight += 0.5; }
                }
                buffer[offset + frame * 2] = (float)(left / leftWeight);
                buffer[offset + frame * 2 + 1] = (float)(right / rightWeight);
            }
            return frames * 2;
        }
    }

    internal static class MediaFoundationDecodeGate
    {
        public static readonly object Sync = new object();
    }

    internal sealed class FfmpegSampleProvider : ISampleProvider, IDisposable
    {
        private readonly Process process;
        private readonly Stream output;
        private readonly WaveFormat waveFormat;
        private byte[] byteBuffer = new byte[32768];
        private bool disposed;

        public FfmpegSampleProvider(string ffmpegPath, string fileName, int sampleRate, double startSeconds, bool backgroundDecode = false)
        {
            if (string.IsNullOrEmpty(ffmpegPath) || !File.Exists(ffmpegPath)) throw new FileNotFoundException("FFmpeg decoder is unavailable", ffmpegPath);
            waveFormat = WaveFormat.CreateIeeeFloatWaveFormat(sampleRate, 2);
            string arguments = "-nostdin -hide_banner -loglevel error -ss " + Math.Max(0, startSeconds).ToString("0.######", CultureInfo.InvariantCulture) +
                " -i " + QuoteArgument(fileName) + " -map 0:a:0 -vn -sn -dn -ac 2 -ar " + sampleRate + " -c:a pcm_f32le -f f32le pipe:1";
            ProcessStartInfo start = new ProcessStartInfo(ffmpegPath, arguments) { UseShellExecute = false, CreateNoWindow = true, RedirectStandardOutput = true, RedirectStandardError = true };
            process = new Process { StartInfo = start };
            process.ErrorDataReceived += delegate { };
            if (!process.Start()) throw new InvalidOperationException("FFmpeg decoder did not start");
            if (backgroundDecode)
            {
                try { process.PriorityClass = ProcessPriorityClass.BelowNormal; } catch { }
            }
            process.BeginErrorReadLine();
            output = process.StandardOutput.BaseStream;
        }

        public WaveFormat WaveFormat { get { return waveFormat; } }

        private static string QuoteArgument(string value) { return "\"" + (value ?? "").Replace("\"", "\\\"") + "\""; }

        public int Read(float[] buffer, int offset, int count)
        {
            if (disposed || count <= 0) return 0;
            int requestedBytes = count * 4;
            if (byteBuffer.Length < requestedBytes) Array.Resize(ref byteBuffer, requestedBytes);
            int received = 0;
            while (received < requestedBytes)
            {
                int read = output.Read(byteBuffer, received, requestedBytes - received);
                if (read <= 0) break;
                received += read;
            }
            received -= received % 4;
            if (received <= 0) return 0;
            Buffer.BlockCopy(byteBuffer, 0, buffer, offset * 4, received);
            return received / 4;
        }

        public void Dispose()
        {
            if (disposed) return; disposed = true;
            try { output.Dispose(); } catch { }
            try { if (!process.HasExited) process.Kill(); } catch { }
            try { process.WaitForExit(800); } catch { }
            process.Dispose();
        }
    }

    internal sealed class ThreadedSampleBufferProvider : ISampleProvider, IDisposable
    {
        private readonly ISampleProvider source;
        private readonly bool serializeReads;
        private readonly object sync = new object();
        private readonly float[] ring;
        private readonly Thread worker;
        private int readIndex;
        private int writeIndex;
        private int availableSamples;
        private bool sourceEnded;
        private bool stopping;
        private Exception failure;

        public ThreadedSampleBufferProvider(ISampleProvider source, int capacityFrames, bool serializeReads, ThreadPriority priority = ThreadPriority.Normal)
        {
            this.source = source;
            this.serializeReads = serializeReads;
            int channels = source.WaveFormat.Channels;
            ring = new float[Math.Max(16384, capacityFrames) * channels];
            worker = new Thread(FillLoop) { IsBackground = true, Name = "Luma PCM decoder" };
            try { worker.Priority = priority; } catch { }
            worker.Start();
        }

        public WaveFormat WaveFormat { get { return source.WaveFormat; } }

        private void FillLoop()
        {
            int channels = WaveFormat.Channels;
            float[] block = new float[4096 * channels];
            try
            {
                while (true)
                {
                    int request;
                    lock (sync)
                    {
                        while (!stopping && ring.Length - availableSamples < channels * 1024) Monitor.Wait(sync, 40);
                        if (stopping) return;
                        request = Math.Min(block.Length, ring.Length - availableSamples);
                        request -= request % channels;
                    }
                    int read;
                    if (serializeReads) lock (MediaFoundationDecodeGate.Sync) read = source.Read(block, 0, request);
                    else read = source.Read(block, 0, request);
                    lock (sync)
                    {
                        if (read <= 0) { sourceEnded = true; Monitor.PulseAll(sync); return; }
                        int first = Math.Min(read, ring.Length - writeIndex);
                        Array.Copy(block, 0, ring, writeIndex, first);
                        if (first < read) Array.Copy(block, first, ring, 0, read - first);
                        writeIndex = (writeIndex + read) % ring.Length;
                        availableSamples += read;
                        Monitor.PulseAll(sync);
                    }
                }
            }
            catch (Exception exception)
            {
                lock (sync) { failure = exception; sourceEnded = true; Monitor.PulseAll(sync); }
            }
        }

        public void Prime(int frames, int timeoutMilliseconds)
        {
            int required = Math.Min(ring.Length, Math.Max(1, frames) * WaveFormat.Channels);
            Stopwatch timer = Stopwatch.StartNew();
            lock (sync)
            {
                while (!stopping && !sourceEnded && availableSamples < required && timer.ElapsedMilliseconds < timeoutMilliseconds)
                    Monitor.Wait(sync, Math.Max(1, timeoutMilliseconds - (int)timer.ElapsedMilliseconds));
                if (failure != null) throw new IOException("Incoming decoder failed during prebuffer", failure);
                if (availableSamples < required)
                {
                    if (sourceEnded) throw new EndOfStreamException("Incoming decoder produced too little audio during prebuffer");
                    throw new TimeoutException("Incoming decoder prebuffer timed out");
                }
            }
        }

        public int Read(float[] buffer, int offset, int count)
        {
            int written = 0;
            while (written < count)
            {
                lock (sync)
                {
                    if (availableSamples == 0 && !sourceEnded && !stopping) Monitor.Wait(sync, 120);
                    if (availableSamples == 0)
                    {
                        if (sourceEnded || stopping) break;
                        Array.Clear(buffer, offset + written, count - written);
                        return count;
                    }
                    int copy = Math.Min(count - written, availableSamples);
                    int first = Math.Min(copy, ring.Length - readIndex);
                    Array.Copy(ring, readIndex, buffer, offset + written, first);
                    if (first < copy) Array.Copy(ring, 0, buffer, offset + written + first, copy - first);
                    readIndex = (readIndex + copy) % ring.Length;
                    availableSamples -= copy;
                    written += copy;
                    Monitor.PulseAll(sync);
                }
            }
            return written;
        }

        public void Dispose()
        {
            lock (sync) { stopping = true; Monitor.PulseAll(sync); }
            if (worker != null && worker.IsAlive) worker.Join(2000);
            IDisposable disposable = source as IDisposable;
            if (disposable != null) try { disposable.Dispose(); } catch { }
        }
    }

    internal sealed class BufferedRateSampleProvider : ISampleProvider
    {
        private readonly ISampleProvider source;
        private readonly int channels;
        private float[] sourceBuffer = new float[65536];
        private int bufferedFrames;
        private double cursorFrames;
        private double sourceFramesDelivered;
        private bool sourceEnded;
        private double rate = 1;

        public BufferedRateSampleProvider(ISampleProvider source)
        {
            this.source = source;
            channels = source.WaveFormat.Channels;
        }

        public WaveFormat WaveFormat { get { return source.WaveFormat; } }
        public double Rate { get { return rate; } set { rate = Math.Max(0.5, Math.Min(1.5, value)); } }
        public double SourceFramesDelivered { get { return sourceFramesDelivered; } }
        public bool Ended { get { return sourceEnded && (int)Math.Floor(cursorFrames) >= bufferedFrames; } }

        public void Prime(int frames)
        {
            EnsureFrames(Math.Max(2, frames));
        }

        public void SnapToSourceFrame()
        {
            double rounded = Math.Round(cursorFrames);
            sourceFramesDelivered += rounded - cursorFrames;
            cursorFrames = rounded;
        }

        private void Compact()
        {
            int consumed = (int)Math.Floor(cursorFrames);
            if (consumed < 8192) return;
            int remaining = Math.Max(0, bufferedFrames - consumed);
            if (remaining > 0) Array.Copy(sourceBuffer, consumed * channels, sourceBuffer, 0, remaining * channels);
            bufferedFrames = remaining;
            cursorFrames -= consumed;
        }

        private bool EnsureFrames(int requiredFrames)
        {
            Compact();
            int requiredIndex = (int)Math.Floor(cursorFrames) + requiredFrames;
            while (!sourceEnded && bufferedFrames < requiredIndex)
            {
                int freeSamples = sourceBuffer.Length - bufferedFrames * channels;
                if (freeSamples < channels * 2048)
                {
                    Array.Resize(ref sourceBuffer, sourceBuffer.Length * 2);
                    freeSamples = sourceBuffer.Length - bufferedFrames * channels;
                }
                int read, requestSamples = Math.Min(freeSamples, channels * 4096);
                lock (MediaFoundationDecodeGate.Sync) read = source.Read(sourceBuffer, bufferedFrames * channels, requestSamples);
                if (read <= 0) { sourceEnded = true; break; }
                bufferedFrames += read / channels;
            }
            return (int)Math.Floor(cursorFrames) < bufferedFrames;
        }

        public int Read(float[] buffer, int offset, int count)
        {
            int requestedFrames = count / channels;
            int writtenFrames = 0;
            while (writtenFrames < requestedFrames)
            {
                if (!EnsureFrames(3)) break;
                int frame1 = (int)Math.Floor(cursorFrames);
                int frame0 = Math.Max(0, frame1 - 1);
                int frame2 = Math.Min(frame1 + 1, bufferedFrames - 1);
                int frame3 = Math.Min(frame1 + 2, bufferedFrames - 1);
                double fraction = cursorFrames - frame1;
                for (int channel = 0; channel < channels; channel++)
                {
                    double p0 = sourceBuffer[frame0 * channels + channel], p1 = sourceBuffer[frame1 * channels + channel];
                    double p2 = sourceBuffer[frame2 * channels + channel], p3 = sourceBuffer[frame3 * channels + channel];
                    double c1 = 0.5 * (p2 - p0), c2 = p0 - 2.5 * p1 + 2 * p2 - 0.5 * p3, c3 = 0.5 * (p3 - p0) + 1.5 * (p1 - p2);
                    buffer[offset + writtenFrames * channels + channel] = (float)(((c3 * fraction + c2) * fraction + c1) * fraction + p1);
                }
                cursorFrames += rate;
                sourceFramesDelivered += rate;
                writtenFrames++;
            }
            return writtenFrames * channels;
        }
    }

    // Time-domain pitch-preserving tempo adjustment for the short beat-match window.
    // A phase vocoder keeps pitch accurately, but its FFT overlap can smear attacks and
    // stereo ambience. WSOLA instead joins similar waveform regions and keeps transients
    // in the time domain. At 1.0x the selected regions are contiguous, so the provider is
    // transparent after the transition handoff.
    internal sealed class WsolaRateSampleProvider : ISampleProvider
    {
        private readonly ISampleProvider source;
        private readonly int channels;
        private readonly int synthesisHop;
        private readonly int overlapFrames;
        private readonly int searchFrames;
        private float[] input = new float[131072];
        private long inputStartFrame;
        private int inputFrames;
        private bool sourceEnded;
        private float[] output = new float[0];
        private int outputOffsetFrames;
        private int outputFrames;
        private double outputRate = 1;
        private float[] previousTail;
        private bool initialized;
        private double nominalStart;
        private double sourceFramesDelivered;
        private double rate = 1;

        public WsolaRateSampleProvider(ISampleProvider source)
        {
            this.source = source;
            channels = source.WaveFormat.Channels;
            int sampleRate = source.WaveFormat.SampleRate;
            overlapFrames = Math.Max(128, (int)Math.Round(sampleRate * 0.010));
            synthesisHop = Math.Max(overlapFrames + 64, (int)Math.Round(sampleRate * 0.030));
            searchFrames = Math.Max(64, (int)Math.Round(sampleRate * 0.008));
            previousTail = new float[overlapFrames * channels];
        }

        public WaveFormat WaveFormat { get { return source.WaveFormat; } }
        public double Rate { get { return rate; } set { rate = Math.Max(0.5, Math.Min(1.5, value)); } }
        public double SourceFramesDelivered { get { return sourceFramesDelivered; } }
        public bool Ended { get { return sourceEnded && outputFrames <= 0 && inputStartFrame + inputFrames <= (long)Math.Floor(nominalStart); } }

        private void EnsureCapacity(int requiredFrames)
        {
            int requiredSamples = requiredFrames * channels;
            if (requiredSamples <= input.Length) return;
            int size = input.Length;
            while (size < requiredSamples) size *= 2;
            Array.Resize(ref input, size);
        }

        private void Compact(long keepFromFrame)
        {
            long removable = Math.Max(0, Math.Min(inputFrames, keepFromFrame - inputStartFrame));
            if (removable < 8192) return;
            int removeFrames = (int)removable;
            int remaining = inputFrames - removeFrames;
            if (remaining > 0) Array.Copy(input, removeFrames * channels, input, 0, remaining * channels);
            inputStartFrame += removeFrames;
            inputFrames = remaining;
        }

        private bool EnsureThrough(long exclusiveFrame)
        {
            Compact(Math.Max(inputStartFrame, (long)Math.Floor(nominalStart) - searchFrames - overlapFrames - 8));
            while (!sourceEnded && inputStartFrame + inputFrames < exclusiveFrame)
            {
                EnsureCapacity(inputFrames + 4096);
                int freeSamples = input.Length - inputFrames * channels;
                int request = Math.Min(freeSamples, 4096 * channels);
                request -= request % channels;
                int read = source.Read(input, inputFrames * channels, request);
                if (read <= 0) { sourceEnded = true; break; }
                inputFrames += read / channels;
            }
            return inputStartFrame + inputFrames >= exclusiveFrame;
        }

        private float Sample(long absoluteFrame, int channel)
        {
            long relative = absoluteFrame - inputStartFrame;
            if (relative < 0 || relative >= inputFrames) return 0;
            return input[(int)relative * channels + channel];
        }

        private double Similarity(long candidate)
        {
            double dot = 0, previousEnergy = 1e-12, candidateEnergy = 1e-12;
            for (int frame = 0; frame < overlapFrames; frame += 4)
                for (int channel = 0; channel < channels; channel++)
                {
                    double a = previousTail[frame * channels + channel];
                    double b = Sample(candidate + frame, channel);
                    dot += a * b; previousEnergy += a * a; candidateEnergy += b * b;
                }
            return dot / Math.Sqrt(previousEnergy * candidateEnergy);
        }

        private long BestCandidate(long expected)
        {
            if (Math.Abs(rate - 1) < 0.001) return expected;
            long availableEnd = inputStartFrame + inputFrames - synthesisHop - overlapFrames;
            long first = Math.Max(inputStartFrame, expected - searchFrames);
            long last = Math.Min(availableEnd, expected + searchFrames);
            if (last <= first) return Math.Max(inputStartFrame, Math.Min(expected, availableEnd));
            long best = first;
            double bestScore = double.NegativeInfinity;
            for (long candidate = first; candidate <= last; candidate += 2)
            {
                double distancePenalty = Math.Abs(candidate - expected) / (double)Math.Max(1, searchFrames) * 0.015;
                double score = Similarity(candidate) - distancePenalty;
                if (score > bestScore) { bestScore = score; best = candidate; }
            }
            long coarse = best;
            for (long candidate = Math.Max(first, coarse - 2); candidate <= Math.Min(last, coarse + 2); candidate++)
            {
                double distancePenalty = Math.Abs(candidate - expected) / (double)Math.Max(1, searchFrames) * 0.015;
                double score = Similarity(candidate) - distancePenalty;
                if (score > bestScore) { bestScore = score; best = candidate; }
            }
            return best;
        }

        private bool GenerateBlock()
        {
            long expected;
            if (!initialized) expected = 0;
            else { nominalStart += rate * synthesisHop; expected = (long)Math.Round(nominalStart); }
            long needEnd = expected + synthesisHop + overlapFrames + searchFrames + 2;
            EnsureThrough(needEnd);
            long availableEnd = inputStartFrame + inputFrames;
            if (availableEnd <= expected) return false;
            long candidate = initialized ? BestCandidate(expected) : Math.Max(inputStartFrame, expected);
            int blockFrames = (int)Math.Min(synthesisHop, Math.Max(0, availableEnd - candidate));
            if (blockFrames <= 0) return false;
            int blockSamples = blockFrames * channels;
            if (output.Length < blockSamples) output = new float[blockSamples];
            int blended = initialized ? Math.Min(overlapFrames, blockFrames) : 0;
            for (int frame = 0; frame < blockFrames; frame++)
                for (int channel = 0; channel < channels; channel++)
                {
                    float value = Sample(candidate + frame, channel);
                    if (frame < blended)
                    {
                        double mix = (frame + 0.5) / blended;
                        value = (float)(previousTail[frame * channels + channel] * (1 - mix) + value * mix);
                    }
                    output[frame * channels + channel] = value;
                }
            int tailFrames = (int)Math.Min(overlapFrames, Math.Max(0, availableEnd - (candidate + synthesisHop)));
            Array.Clear(previousTail, 0, previousTail.Length);
            for (int frame = 0; frame < tailFrames; frame++)
                for (int channel = 0; channel < channels; channel++)
                    previousTail[frame * channels + channel] = Sample(candidate + synthesisHop + frame, channel);
            if (!initialized) nominalStart = candidate;
            initialized = true;
            outputOffsetFrames = 0;
            outputFrames = blockFrames;
            outputRate = rate;
            return true;
        }

        public void Prime(int frames)
        {
            EnsureThrough(Math.Max(frames, synthesisHop + overlapFrames + searchFrames + 2));
        }

        public void SnapToSourceFrame() { sourceFramesDelivered = Math.Round(sourceFramesDelivered); }

        public int Read(float[] buffer, int offset, int count)
        {
            int requestedFrames = count / channels, writtenFrames = 0;
            while (writtenFrames < requestedFrames)
            {
                if (outputFrames <= 0 && !GenerateBlock()) break;
                int copyFrames = Math.Min(requestedFrames - writtenFrames, outputFrames);
                Array.Copy(output, outputOffsetFrames * channels, buffer, offset + writtenFrames * channels, copyFrames * channels);
                outputOffsetFrames += copyFrames;
                outputFrames -= copyFrames;
                writtenFrames += copyFrames;
                sourceFramesDelivered += copyFrames * outputRate;
            }
            return writtenFrames * channels;
        }
    }

    internal sealed class TrackSampleSource : IDisposable
    {
        private readonly string fileName;
        private readonly string ffmpegPath;
        private readonly int outputSampleRate;
        private bool variableRate;
        private bool preservePitch;
        private MediaFoundationReader reader;
        private ThreadedSampleBufferProvider threadedProvider;
        private ISampleProvider directProvider;
        private BufferedRateSampleProvider rateProvider;
        private WsolaRateSampleProvider wsolaProvider;
        private double startSeconds;
        private double durationSeconds;
        private double directFramesDelivered;
        private bool directEnded;

        public TrackSampleSource(string fileName, int outputSampleRate, double startSeconds, bool variableRate, string ffmpegPath, bool preservePitch = false)
        {
            this.fileName = fileName;
            this.ffmpegPath = ffmpegPath;
            this.outputSampleRate = outputSampleRate;
            this.variableRate = variableRate;
            this.preservePitch = variableRate && preservePitch;
            Open(startSeconds);
        }

        public WaveFormat WaveFormat { get { return variableRate ? (wsolaProvider == null ? rateProvider.WaveFormat : wsolaProvider.WaveFormat) : directProvider.WaveFormat; } }
        public double DurationSeconds { get { return durationSeconds; } }
        public double PositionSeconds { get { return Math.Min(durationSeconds, startSeconds + (variableRate ? (wsolaProvider == null ? rateProvider.SourceFramesDelivered : wsolaProvider.SourceFramesDelivered) : directFramesDelivered) / outputSampleRate); } }
        public bool Ended { get { return (variableRate ? (wsolaProvider == null ? rateProvider.Ended : wsolaProvider.Ended) : directEnded) || PositionSeconds >= durationSeconds - 0.0001; } }
        public double Rate { get { return variableRate ? (wsolaProvider == null ? rateProvider.Rate : wsolaProvider.Rate) : 1; } set { if (variableRate) { if (wsolaProvider == null) rateProvider.Rate = value; else wsolaProvider.Rate = value; } } }

        private void Open(double position)
        {
            ISampleProvider provider;
            bool preciseDecoder = !string.IsNullOrEmpty(ffmpegPath) && (variableRate || position > 0.0001);
            if (preciseDecoder)
            {
                lock (MediaFoundationDecodeGate.Sync)
                    using (MediaFoundationReader durationReader = new MediaFoundationReader(fileName)) durationSeconds = durationReader.TotalTime.TotalSeconds;
                startSeconds = Math.Max(0, Math.Min(position, durationSeconds));
                provider = new FfmpegSampleProvider(ffmpegPath, fileName, outputSampleRate, startSeconds, variableRate);
            }
            else
            {
                lock (MediaFoundationDecodeGate.Sync)
                {
                    reader = new MediaFoundationReader(fileName);
                    durationSeconds = reader.TotalTime.TotalSeconds;
                    startSeconds = Math.Max(0, Math.Min(position, durationSeconds));
                    provider = reader.ToSampleProvider();
                }
            }
            if (provider.WaveFormat.Channels == 1) provider = new MonoToStereoSampleProvider(provider);
            else if (provider.WaveFormat.Channels > 2) provider = new StereoFoldDownSampleProvider(provider);
            if (provider.WaveFormat.SampleRate != outputSampleRate) provider = new WdlResamplingSampleProvider(provider, outputSampleRate);
            directFramesDelivered = 0; directEnded = false;
            ThreadPriority decoderPriority = variableRate ? ThreadPriority.BelowNormal : ThreadPriority.Normal;
            threadedProvider = new ThreadedSampleBufferProvider(provider, outputSampleRate * 2, !preciseDecoder, decoderPriority);
            if (variableRate)
            {
                if (preservePitch) wsolaProvider = new WsolaRateSampleProvider(threadedProvider);
                else rateProvider = new BufferedRateSampleProvider(threadedProvider);
            }
            else directProvider = threadedProvider;
        }

        public void Prime()
        {
            if (!variableRate) return;
            int frames = Math.Max(2048, outputSampleRate / 8);
            threadedProvider.Prime(frames, 4000);
            if (wsolaProvider == null) rateProvider.Prime(frames); else wsolaProvider.Prime(frames);
        }
        public int Read(float[] buffer, int offset, int frames)
        {
            if (variableRate) return (wsolaProvider == null ? rateProvider.Read(buffer, offset, frames * 2) : wsolaProvider.Read(buffer, offset, frames * 2)) / 2;
            int read = directProvider.Read(buffer, offset, frames * 2);
            int readFrames = read / 2; directFramesDelivered += readFrames; if (readFrames <= 0) directEnded = true; return readFrames;
        }
        public void SnapToSourceFrame() { if (variableRate) { if (wsolaProvider == null) rateProvider.SnapToSourceFrame(); else wsolaProvider.SnapToSourceFrame(); } }

        public void EnablePitchPreservingRate()
        {
            if (wsolaProvider != null) return;
            double position = PositionSeconds;
            ISampleProvider source = variableRate ? (ISampleProvider)rateProvider : directProvider;
            wsolaProvider = new WsolaRateSampleProvider(source);
            startSeconds = position;
            directFramesDelivered = 0;
            variableRate = true;
            preservePitch = true;
        }

        public void Seek(double seconds)
        {
            DisposeReader();
            Open(seconds);
        }

        private void DisposeReader()
        {
            if (threadedProvider != null) { threadedProvider.Dispose(); threadedProvider = null; }
            lock (MediaFoundationDecodeGate.Sync) if (reader != null) { reader.Dispose(); reader = null; }
            directProvider = null; rateProvider = null; wsolaProvider = null;
        }

        public void Dispose() { DisposeReader(); }
    }

    internal sealed class NativeTimelineEvent
    {
        public long OutputFrame;
        public string Json;
    }

    internal sealed class NativeTimelineSegment
    {
        public long OutputFrame;
        public double SourcePosition;
        public double Duration;
        public double SourceRate = 1;
    }

    internal sealed class NativeAutomixProvider : ISampleProvider, IDisposable
    {
        internal const int TransitionRecipeVersion = 1;
        internal const int TransitionExecutorContractVersion = 2;

        private sealed class ArmedTransition
        {
            public NativeTransitionRequest Request;
            public TrackSampleSource Incoming;
            public long ElapsedFrames;
            public bool Active;
            public bool Primed;
            public double LastOutgoingGain = 1;
            public double LastIncomingGain;
            public double LastRequestedRate = 1;
            public double LastAppliedRate = 1;
            public double LastRateProgress;
            public long NextDisplayFrame;
        }

        private readonly object sync = new object();
        private readonly int sampleRate;
        private readonly string ffmpegPath;
        private readonly WaveFormat waveFormat;
        private TrackSampleSource current;
        private ArmedTransition transition;
        private float[] outgoingBuffer = new float[0];
        private float[] incomingBuffer = new float[0];
        private readonly List<NativeTimelineEvent> events = new List<NativeTimelineEvent>();
        private readonly List<NativeTimelineSegment> segments = new List<NativeTimelineSegment>();
        private long totalOutputFrames;
        private double postHandoffGain = 1;
        private long postHandoffFrames;
        private double limiterGain = 1;
        private double limiterAttack = 0.5;
        private double limiterRelease = 0.0025;

        public NativeAutomixProvider(string fileName, int outputSampleRate, double startSeconds, string ffmpegPath = "")
        {
            sampleRate = outputSampleRate;
            this.ffmpegPath = ffmpegPath;
            waveFormat = WaveFormat.CreateIeeeFloatWaveFormat(sampleRate, 2);
            current = new TrackSampleSource(fileName, sampleRate, startSeconds, false, ffmpegPath);
            segments.Add(new NativeTimelineSegment { OutputFrame = 0, SourcePosition = current.PositionSeconds, Duration = current.DurationSeconds });
        }

        public WaveFormat WaveFormat { get { return waveFormat; } }
        public long TotalOutputFrames { get { lock (sync) return totalOutputFrames; } }
        public double DurationSeconds { get { lock (sync) return current.DurationSeconds; } }
        public double CurrentPosition { get { lock (sync) return current.PositionSeconds; } }
        public bool Ended { get { lock (sync) return transition == null && current.Ended; } }
        public bool TransitionActive { get { lock (sync) return transition != null && transition.Active; } }

        private static double Curve(double[] values, double progress, double fallback)
        {
            if (values == null || values.Length == 0) return fallback;
            if (values.Length == 1) return values[0];
            double scaled = Math.Max(0, Math.Min(1, progress)) * (values.Length - 1);
            int first = (int)Math.Floor(scaled), second = Math.Min(values.Length - 1, first + 1);
            double fraction = scaled - first;
            return values[first] + (values[second] - values[first]) * fraction;
        }

        private static double Smooth(double value)
        {
            double clamped = Math.Max(0, Math.Min(1, value));
            return clamped * clamped * (3 - 2 * clamped);
        }

        private static double LimiterDesiredGain(double peak, NativeTransitionLimiter limiter)
        {
            if (peak <= 0) return 1;
            double thresholdDb = limiter == null ? -0.45 : Math.Min(0, limiter.thresholdDb);
            double ratio = limiter == null ? 3 : Math.Max(1, limiter.ratio);
            double kneeDb = limiter == null ? 1 : Math.Max(0, limiter.kneeDb);
            double peakDb = 20 * Math.Log10(Math.Max(1e-9, peak));
            double overDb = peakDb - thresholdDb;
            if (overDb <= 0 || ratio <= 1.0001) return 1;
            double compressedOver;
            if (kneeDb > 0 && overDb < kneeDb)
            {
                double kneeProgress = overDb / kneeDb;
                compressedOver = kneeDb * (1 - 1 / ratio) * kneeProgress * kneeProgress * 0.5;
            }
            else
            {
                compressedOver = kneeDb * (1 - 1 / ratio) * 0.5 + (overDb - kneeDb) / ratio;
            }
            double targetDb = thresholdDb + Math.Max(0, compressedOver);
            return Math.Pow(10, (targetDb - peakDb) / 20.0);
        }

        internal static string ValidateTransitionRequest(NativeTransitionRequest request)
        {
            if (request == null) return "Invalid transition request";
            if (request.recipeVersion != TransitionRecipeVersion) return "recipeVersion is not supported by this native executor";
            if (request.executorContractVersion != TransitionExecutorContractVersion) return "executorContractVersion is not supported by this native executor";
            if (string.IsNullOrEmpty(request.requestId)) return "requestId is required";
            if (string.IsNullOrEmpty(request.incomingId)) return "incomingId is required";
            if (string.IsNullOrEmpty(request.incomingPath)) return "incomingPath is required";
            if (!string.Equals(request.kind, "beatmatch", StringComparison.OrdinalIgnoreCase) &&
                !string.Equals(request.kind, "phrase-blend", StringComparison.OrdinalIgnoreCase) &&
                !string.Equals(request.kind, "crossfade", StringComparison.OrdinalIgnoreCase))
                return "kind must be beatmatch, phrase-blend or crossfade";
            Action<string, double> finite = delegate(string name, double value) {
                if (double.IsNaN(value) || double.IsInfinity(value)) throw new InvalidOperationException(name + " must be finite");
            };
            try
            {
                finite("startAt", request.startAt); finite("duration", request.duration);
                finite("incomingDelay", request.incomingDelay); finite("incomingDuration", request.incomingDuration);
                finite("introOffset", request.introOffset); finite("playbackRate", request.playbackRate);
                finite("outgoingPlaybackRate", request.outgoingPlaybackRate);
                finite("maxPlaybackRateShift", request.maxPlaybackRateShift);
            }
            catch (InvalidOperationException exception) { return exception.Message; }
            if (request.startAt < 0) return "startAt must be non-negative";
            if (request.duration <= 0) return "duration must be positive";
            if (request.incomingDelay < 0 || request.incomingDelay > Math.Max(0, request.duration - 0.1)) return "incomingDelay is outside the transition window";
            if (request.incomingDuration < 0.1 || request.incomingDuration > Math.Max(0.1, request.duration - request.incomingDelay)) return "incomingDuration is outside the incoming window";
            if (request.playbackRate < 0.5 || request.playbackRate > 1.5) return "playbackRate is outside the executor range";
            if (request.outgoingPlaybackRate < 0.5 || request.outgoingPlaybackRate > 1.5) return "outgoingPlaybackRate is outside the executor range";
            if (request.maxPlaybackRateShift < 0.01 || request.maxPlaybackRateShift > 0.4) return "maxPlaybackRateShift is outside the supported range";
            NativeRateEnvelope envelope = request.rateEnvelope;
            if (envelope == null || envelope.enter <= 0 || envelope.enter >= 1 || envelope.settle <= envelope.enter || envelope.settle >= 1 || envelope.correction < 0 || envelope.correction > 1)
                return "rateEnvelope is outside the executor contract";
            NativeTransitionCurves curves = request.curves;
            if (curves == null || curves.fadeOut == null || curves.fadeIn == null || curves.playbackRate == null || curves.outgoingPlaybackRate == null ||
                curves.fadeOut.Length < 2 || curves.fadeIn.Length != curves.fadeOut.Length || curves.playbackRate.Length != curves.fadeOut.Length || curves.outgoingPlaybackRate.Length != curves.fadeOut.Length)
                return "transition curves must have matching point counts";
            for (int index = 0; index < curves.fadeOut.Length; index++)
                if (double.IsNaN(curves.fadeOut[index]) || double.IsInfinity(curves.fadeOut[index]) ||
                    double.IsNaN(curves.fadeIn[index]) || double.IsInfinity(curves.fadeIn[index]) ||
                    double.IsNaN(curves.playbackRate[index]) || double.IsInfinity(curves.playbackRate[index]) ||
                    double.IsNaN(curves.outgoingPlaybackRate[index]) || double.IsInfinity(curves.outgoingPlaybackRate[index]))
                    return "transition curves contain a non-finite value";
            NativePitchPreservation pitch = request.pitchPreservation;
            if (pitch == null || !pitch.enabled || !string.Equals(pitch.mode, "time-stretch", StringComparison.OrdinalIgnoreCase) ||
                (string.Equals(request.kind, "beatmatch", StringComparison.OrdinalIgnoreCase) && !pitch.required))
                return "beatmatch requires enabled time-stretch pitch preservation";
            NativeTransitionLimiter limiter = request.limiter;
            if (limiter == null || limiter.thresholdDb < -60 || limiter.thresholdDb > 0 || limiter.ratio < 1 || limiter.ratio > 20 ||
                limiter.kneeDb < 0 || limiter.kneeDb > 12 || limiter.attackSeconds < 0.001 || limiter.attackSeconds > 0.1 ||
                limiter.releaseSeconds < 0.02 || limiter.releaseSeconds > 1)
                return "limiter is outside the executor contract";
            return "";
        }

        internal static double RateAt(NativeTransitionRequest request, double elapsedSeconds, bool outgoing = false)
        {
            if (request == null || !string.Equals(request.kind, "beatmatch", StringComparison.OrdinalIgnoreCase)) return 1;
            double duration = Math.Max(0.1, request.duration);
            double incomingDelay = Math.Max(0, Math.Min(duration - 0.1, request.incomingDelay));
            double incomingWindow = Math.Max(0.1, duration - incomingDelay);
            double incomingDuration = request.incomingDuration > 0 ? request.incomingDuration : incomingWindow;
            incomingDuration = Math.Max(0.1, Math.Min(incomingWindow, incomingDuration));
            double progress = Math.Max(0, Math.Min(1, (Math.Max(0, elapsedSeconds) - incomingDelay) / incomingDuration));
            double enter = request.rateEnvelope == null ? 0.14 : request.rateEnvelope.enter;
            double settle = request.rateEnvelope == null ? 0.72 : request.rateEnvelope.settle;
            enter = Math.Max(0.01, enter);
            settle = Math.Max(enter + 0.01, settle);
            double blend;
            if (progress < enter) blend = progress / enter;
            else if (progress > settle) blend = 1 - (progress - settle) / Math.Max(0.01, 1 - settle);
            else blend = 1;
            blend = Math.Max(0, Math.Min(1, blend));
            double matched = outgoing ? request.outgoingPlaybackRate : request.playbackRate;
            if (double.IsNaN(matched) || double.IsInfinity(matched) || Math.Abs(matched) < 0.0001)
                matched = Curve(request.curves == null ? null : request.curves.playbackRate, elapsedSeconds / duration, 1);
            double maxShift = request.maxPlaybackRateShift > 0 ? request.maxPlaybackRateShift : 0.15;
            maxShift = Math.Max(0.01, Math.Min(0.4, maxShift));
            return Math.Max(0.5, Math.Min(1.5, Math.Max(1 - maxShift, Math.Min(1 + maxShift, 1 + (matched - 1) * blend))));
        }

        private void QueueEvent(long frame, string json)
        {
            events.Add(new NativeTimelineEvent { OutputFrame = frame, Json = json });
        }

        public List<string> TakeEvents(long audibleFrame)
        {
            lock (sync)
            {
                List<string> ready = new List<string>();
                for (int index = events.Count - 1; index >= 0; index--)
                    if (events[index].OutputFrame <= audibleFrame) { ready.Insert(0, events[index].Json); events.RemoveAt(index); }
                return ready;
            }
        }

        public double PositionAtFrame(long audibleFrame, out double duration)
        {
            lock (sync)
            {
                int first = 0, last = segments.Count - 1;
                while (first < last) { int middle = (first + last + 1) / 2; if (segments[middle].OutputFrame <= audibleFrame) first = middle; else last = middle - 1; }
                NativeTimelineSegment segment = segments[first];
                // Keep the audible segment and all queued future segments, rather than an entire playback session.
                if (first > 512) segments.RemoveRange(0, first);
                duration = segment.Duration;
                return Math.Min(duration, segment.SourcePosition + Math.Max(0, audibleFrame - segment.OutputFrame) * segment.SourceRate / sampleRate);
            }
        }

        public bool Arm(NativeTransitionRequest request, out string error)
        {
            error = "";
            error = ValidateTransitionRequest(request);
            if (error != "") return false;
            TrackSampleSource incoming = null;
            try
            {
                bool preservePitch = string.Equals(request.kind, "beatmatch", StringComparison.OrdinalIgnoreCase) && request.pitchPreservation.enabled;
                incoming = new TrackSampleSource(request.incomingPath, sampleRate, Math.Max(0, request.introOffset), true, ffmpegPath, preservePitch);
                incoming.Prime();
                lock (sync)
                {
                    if (transition != null)
                    {
                        incoming.Dispose(); error = "A transition is already armed"; return false;
                    }
                    transition = new ArmedTransition { Request = request, Incoming = incoming, Primed = true };
                }
                return true;
            }
            catch (Exception exception)
            {
                if (incoming != null) incoming.Dispose();
                error = exception.Message; return false;
            }
        }

        public bool CancelTransition(string reason)
        {
            TrackSampleSource dispose = null;
            lock (sync)
            {
                if (transition == null) return false;
                dispose = transition.Incoming;
                postHandoffGain = transition.Active ? Math.Max(0, Math.Min(1, transition.LastOutgoingGain * limiterGain)) : 1;
                postHandoffFrames = 0;
                limiterGain = 1;
                string requestId = transition.Request.requestId;
                transition = null;
                current.Rate = 1;
                segments.Add(new NativeTimelineSegment { OutputFrame = totalOutputFrames, SourcePosition = current.PositionSeconds, Duration = current.DurationSeconds });
                QueueEvent(totalOutputFrames, "{\"event\":\"transition-cancelled\",\"requestId\":" + Json.Quote(requestId) + ",\"reason\":" + Json.Quote(reason) + "}");
            }
            ThreadPool.QueueUserWorkItem(delegate { dispose.Dispose(); });
            return true;
        }

        public void Seek(double seconds)
        {
            CancelTransition("seek");
            lock (sync)
            {
                current.Seek(seconds);
                segments.Clear();
                segments.Add(new NativeTimelineSegment { OutputFrame = totalOutputFrames, SourcePosition = current.PositionSeconds, Duration = current.DurationSeconds });
                postHandoffGain = 1; postHandoffFrames = 0; limiterGain = 1;
            }
        }

        private void EnsureBuffers(int frames)
        {
            int samples = frames * 2;
            if (outgoingBuffer.Length < samples) outgoingBuffer = new float[samples];
            if (incomingBuffer.Length < samples) incomingBuffer = new float[samples];
            Array.Clear(outgoingBuffer, 0, samples);
            Array.Clear(incomingBuffer, 0, samples);
        }

        private void BeginTransition(ArmedTransition armed)
        {
            if (string.Equals(armed.Request.kind, "beatmatch", StringComparison.OrdinalIgnoreCase)) current.EnablePitchPreservingRate();
            armed.Active = true;
            armed.ElapsedFrames = 0;
            armed.LastRequestedRate = armed.Request.playbackRate > 0 ? armed.Request.playbackRate : 1;
            armed.LastAppliedRate = 1;
            armed.LastRateProgress = 0;
            double attackSeconds = armed.Request.limiter == null ? 0.008 : armed.Request.limiter.attackSeconds;
            double releaseSeconds = armed.Request.limiter == null ? 0.16 : armed.Request.limiter.releaseSeconds;
            attackSeconds = Math.Max(0.001, Math.Min(0.1, attackSeconds));
            releaseSeconds = Math.Max(0.02, Math.Min(1.0, releaseSeconds));
            limiterAttack = 1 - Math.Exp(-1.0 / Math.Max(1.0, attackSeconds * sampleRate));
            limiterRelease = 1 - Math.Exp(-1.0 / Math.Max(1.0, releaseSeconds * sampleRate));
            limiterGain = 1;
            QueueEvent(totalOutputFrames, "{\"event\":\"transition-start\",\"requestId\":" + Json.Quote(armed.Request.requestId) +
                ",\"kind\":" + Json.Quote(armed.Request.kind) +
                ",\"requestedRate\":" + armed.LastRequestedRate.ToString("0.######", CultureInfo.InvariantCulture) +
                ",\"incomingDelay\":" + armed.Request.incomingDelay.ToString("0.######", CultureInfo.InvariantCulture) +
                ",\"incomingDuration\":" + armed.Request.incomingDuration.ToString("0.######", CultureInfo.InvariantCulture) + "}");
        }

        private void FinishTransition(ArmedTransition armed)
        {
            TrackSampleSource outgoing = current;
            current = armed.Incoming;
            double positionBeforeSnap = current.PositionSeconds;
            current.Rate = 1;
            current.SnapToSourceFrame();
            double positionAfterSnap = current.PositionSeconds;
            postHandoffGain = Math.Max(0, Math.Min(1, armed.LastIncomingGain * limiterGain));
            postHandoffFrames = 0;
            limiterGain = 1;
            segments.Add(new NativeTimelineSegment { OutputFrame = totalOutputFrames, SourcePosition = current.PositionSeconds, Duration = current.DurationSeconds });
            QueueEvent(totalOutputFrames, "{\"event\":\"handoff\",\"requestId\":" + Json.Quote(armed.Request.requestId) +
                ",\"incomingId\":" + Json.Quote(armed.Request.incomingId) + ",\"position\":" + current.PositionSeconds.ToString("0.######", CultureInfo.InvariantCulture) +
                ",\"duration\":" + current.DurationSeconds.ToString("0.######", CultureInfo.InvariantCulture) +
                ",\"requestedRate\":" + armed.LastRequestedRate.ToString("0.######", CultureInfo.InvariantCulture) +
                ",\"lastAppliedRate\":" + armed.LastAppliedRate.ToString("0.######", CultureInfo.InvariantCulture) +
                ",\"lastRateProgress\":" + armed.LastRateProgress.ToString("0.######", CultureInfo.InvariantCulture) +
                ",\"positionBeforeSnap\":" + positionBeforeSnap.ToString("0.######", CultureInfo.InvariantCulture) +
                ",\"positionAfterSnap\":" + positionAfterSnap.ToString("0.######", CultureInfo.InvariantCulture) + "}");
            transition = null;
            ThreadPool.QueueUserWorkItem(delegate { outgoing.Dispose(); });
        }

        private float ApplyPostGain(float sample)
        {
            if (postHandoffGain >= 0.999999) return sample;
            double progress = Math.Min(1, postHandoffFrames / Math.Max(1.0, sampleRate * 0.12));
            double smooth = progress * progress * (3 - 2 * progress);
            return (float)(sample * (postHandoffGain + (1 - postHandoffGain) * smooth));
        }

        public int Read(float[] buffer, int offset, int count)
        {
            lock (sync)
            {
                int requestedFrames = count / 2, writtenFrames = 0;
                while (writtenFrames < requestedFrames)
                {
                    ArmedTransition armed = transition;
                    if (armed != null && !armed.Active && !armed.Primed)
                    {
                        try { armed.Incoming.Prime(); armed.Primed = true; }
                        catch (Exception exception)
                        {
                            TrackSampleSource failedIncoming = armed.Incoming;
                            QueueEvent(totalOutputFrames, "{\"event\":\"transition-error\",\"requestId\":" + Json.Quote(armed.Request.requestId) +
                                ",\"phase\":\"runtime-prime\",\"message\":" + Json.Quote(exception.Message) + "}");
                            transition = null;
                            ThreadPool.QueueUserWorkItem(delegate { failedIncoming.Dispose(); });
                            armed = null;
                        }
                    }
                    if (armed != null && !armed.Active && current.PositionSeconds >= armed.Request.startAt - 0.5 / sampleRate) BeginTransition(armed);
                    if (armed == null || !armed.Active)
                    {
                        int frames = Math.Min(256, requestedFrames - writtenFrames);
                        if (armed != null)
                        {
                            int untilStart = (int)Math.Floor((armed.Request.startAt - current.PositionSeconds) * sampleRate);
                            if (untilStart > 0) frames = Math.Min(frames, untilStart);
                            else { BeginTransition(armed); continue; }
                        }
                        EnsureBuffers(frames);
                        current.Rate = 1;
                        int got = current.Read(outgoingBuffer, 0, frames);
                        if (got <= 0) break;
                        for (int frame = 0; frame < got; frame++)
                        {
                            buffer[offset + (writtenFrames + frame) * 2] = ApplyPostGain(outgoingBuffer[frame * 2]);
                            buffer[offset + (writtenFrames + frame) * 2 + 1] = ApplyPostGain(outgoingBuffer[frame * 2 + 1]);
                            if (postHandoffGain < 0.999999) postHandoffFrames++;
                        }
                        if (postHandoffGain < 0.999999 && postHandoffFrames >= sampleRate * 0.12) postHandoffGain = 1;
                        writtenFrames += got; totalOutputFrames += got;
                        if (got < frames) break;
                        continue;
                    }

                    long durationFrames = Math.Max(1, (long)Math.Round(Math.Max(0.1, armed.Request.duration) * sampleRate));
                    int transitionFrames = (int)Math.Min(Math.Min(64, requestedFrames - writtenFrames), durationFrames - armed.ElapsedFrames);
                    if (transitionFrames <= 0) { FinishTransition(armed); continue; }
                    long delayFrames = Math.Max(0, (long)Math.Round(armed.Request.incomingDelay * sampleRate));
                    if (armed.ElapsedFrames < delayFrames) transitionFrames = (int)Math.Min(transitionFrames, delayFrames - armed.ElapsedFrames);
                    EnsureBuffers(transitionFrames);
                    double middleElapsedSeconds = (armed.ElapsedFrames + transitionFrames * 0.5) / (double)sampleRate;
                    current.Rate = RateAt(armed.Request, middleElapsedSeconds, true);
                    double outgoingPosition = current.PositionSeconds;
                    int outgoingFrames = current.Read(outgoingBuffer, 0, transitionFrames);
                    segments.Add(new NativeTimelineSegment { OutputFrame = totalOutputFrames, SourcePosition = outgoingPosition, Duration = current.DurationSeconds,
                        SourceRate = outgoingFrames > 0 ? (current.PositionSeconds - outgoingPosition) * sampleRate / outgoingFrames : 0 });
                    int incomingFrames = 0;
                    if (armed.ElapsedFrames >= delayFrames)
                    {
                        armed.LastRateProgress = Math.Max(0, Math.Min(1, (middleElapsedSeconds - armed.Request.incomingDelay) /
                            Math.Max(0.1, armed.Request.incomingDuration > 0 ? armed.Request.incomingDuration : armed.Request.duration - armed.Request.incomingDelay)));
                        armed.Incoming.Rate = RateAt(armed.Request, middleElapsedSeconds);
                        armed.LastAppliedRate = armed.Incoming.Rate;
                        incomingFrames = armed.Incoming.Read(incomingBuffer, 0, transitionFrames);
                    }
                    for (int frame = 0; frame < transitionFrames; frame++)
                    {
                        double progress = (armed.ElapsedFrames + frame) / (double)durationFrames;
                        double outGain = Curve(armed.Request.curves == null ? null : armed.Request.curves.fadeOut, progress, 1 - progress);
                        double inGain = Curve(armed.Request.curves == null ? null : armed.Request.curves.fadeIn, progress, progress);
                        armed.LastOutgoingGain = outGain; armed.LastIncomingGain = inGain;
                        double left = (frame < outgoingFrames ? outgoingBuffer[frame * 2] : 0) * outGain + (frame < incomingFrames ? incomingBuffer[frame * 2] : 0) * inGain;
                        double right = (frame < outgoingFrames ? outgoingBuffer[frame * 2 + 1] : 0) * outGain + (frame < incomingFrames ? incomingBuffer[frame * 2 + 1] : 0) * inGain;
                        double peak = Math.Max(Math.Abs(left), Math.Abs(right));
                        double desired = LimiterDesiredGain(peak, armed.Request.limiter);
                        limiterGain += (desired - limiterGain) * (desired < limiterGain ? limiterAttack : limiterRelease);
                        buffer[offset + (writtenFrames + frame) * 2] = (float)(left * limiterGain);
                        buffer[offset + (writtenFrames + frame) * 2 + 1] = (float)(right * limiterGain);
                    }
                    writtenFrames += transitionFrames; totalOutputFrames += transitionFrames; armed.ElapsedFrames += transitionFrames;
                    // Frame-stamped telemetry only: audio samples and handoff timing are unchanged.
                    // Emit only once the incoming deck has real samples and clearly leads the fade.
                    if (incomingFrames > 0 && totalOutputFrames >= armed.NextDisplayFrame &&
                        (armed.NextDisplayFrame != 0 || (armed.LastIncomingGain > .02 &&
                         (outgoingFrames <= 0 || armed.LastIncomingGain >= armed.LastOutgoingGain * 1.06))))
                    {
                        armed.NextDisplayFrame = totalOutputFrames + Math.Max(1, sampleRate / 10);
                        QueueEvent(totalOutputFrames, "{\"event\":\"transition-display\",\"requestId\":" + Json.Quote(armed.Request.requestId) +
                            ",\"position\":" + armed.Incoming.PositionSeconds.ToString("0.######", CultureInfo.InvariantCulture) +
                            ",\"duration\":" + armed.Incoming.DurationSeconds.ToString("0.######", CultureInfo.InvariantCulture) + "}");
                    }
                    if (armed.ElapsedFrames >= durationFrames) FinishTransition(armed);
                }
                return writtenFrames * 2;
            }
        }

        public void Dispose()
        {
            lock (sync)
            {
                if (transition != null) transition.Incoming.Dispose();
                transition = null;
                if (current != null) current.Dispose();
                current = null;
            }
        }
    }

    internal static class Program
    {
        private const int WH_KEYBOARD_LL = 13;
        private const int WM_KEYDOWN = 0x0100;
        private const int WM_KEYUP = 0x0101;
        private const int WM_SYSKEYDOWN = 0x0104;
        private const int WM_SYSKEYUP = 0x0105;
        private const int WM_QUIT = 0x0012;
        private const int VK_MEDIA_NEXT_TRACK = 0xB0;
        private const int VK_MEDIA_PREV_TRACK = 0xB1;
        private const int VK_MEDIA_STOP = 0xB2;
        private const int VK_MEDIA_PLAY_PAUSE = 0xB3;

        private delegate IntPtr LowLevelKeyboardProc(int nCode, IntPtr wParam, IntPtr lParam);

        [StructLayout(LayoutKind.Sequential)]
        private struct KbdLlHookStruct
        {
            public int VkCode;
            public int ScanCode;
            public int Flags;
            public int Time;
            public IntPtr ExtraInfo;
        }

        [StructLayout(LayoutKind.Sequential)]
        private struct NativePoint
        {
            public int X;
            public int Y;
        }

        [StructLayout(LayoutKind.Sequential)]
        private struct NativeMessage
        {
            public IntPtr Window;
            public uint Message;
            public UIntPtr WParam;
            public IntPtr LParam;
            public uint Time;
            public NativePoint Point;
            public uint Private;
        }

        [DllImport("user32.dll", SetLastError = true)]
        private static extern IntPtr SetWindowsHookEx(int idHook, LowLevelKeyboardProc callback, IntPtr module, uint threadId);

        [DllImport("user32.dll", SetLastError = true)]
        private static extern bool UnhookWindowsHookEx(IntPtr hook);

        [DllImport("user32.dll")]
        private static extern IntPtr CallNextHookEx(IntPtr hook, int nCode, IntPtr wParam, IntPtr lParam);

        [DllImport("user32.dll")]
        private static extern int GetMessage(out NativeMessage message, IntPtr window, uint minimum, uint maximum);

        [DllImport("user32.dll")]
        private static extern bool TranslateMessage(ref NativeMessage message);

        [DllImport("user32.dll")]
        private static extern IntPtr DispatchMessage(ref NativeMessage message);

        [DllImport("kernel32.dll", CharSet = CharSet.Auto, SetLastError = true)]
        private static extern IntPtr GetModuleHandle(string moduleName);

        [DllImport("kernel32.dll")]
        private static extern uint GetCurrentThreadId();

        [DllImport("user32.dll", SetLastError = true)]
        private static extern bool PostThreadMessage(uint threadId, uint message, UIntPtr wParam, IntPtr lParam);

        private static readonly object outputSync = new object();
        private static volatile bool stopping;
        private static string lastAsioError = "";
        private static LowLevelKeyboardProc mediaHookCallback;
        private static IntPtr mediaHook = IntPtr.Zero;

        private static void Emit(string json)
        {
            lock (outputSync) { Console.WriteLine(json); Console.Out.Flush(); }
        }

        private static string WorkingSetJson()
        {
            try { return (Process.GetCurrentProcess().WorkingSet64 / 1048576.0).ToString("0.0", CultureInfo.InvariantCulture); }
            catch { return "0"; }
        }

        private static string MediaActionForKey(int key)
        {
            if (key == VK_MEDIA_NEXT_TRACK) return "next";
            if (key == VK_MEDIA_PREV_TRACK) return "previous";
            if (key == VK_MEDIA_PLAY_PAUSE) return "play-pause";
            return "";
        }

        private static IntPtr HandleMediaKey(int nCode, IntPtr wParam, IntPtr lParam)
        {
            if (nCode >= 0)
            {
                KbdLlHookStruct data = (KbdLlHookStruct)Marshal.PtrToStructure(lParam, typeof(KbdLlHookStruct));
                string action = MediaActionForKey(data.VkCode);
                if (action.Length > 0)
                {
                    long message = wParam.ToInt64();
                    if (message == WM_KEYDOWN || message == WM_SYSKEYDOWN)
                        Emit("{\"event\":\"media-key\",\"action\":" + Json.Quote(action) + "}");
                    return (IntPtr)1;
                }
            }
            return CallNextHookEx(mediaHook, nCode, wParam, lParam);
        }

        private static void InstallMediaHook()
        {
            if (mediaHook != IntPtr.Zero) return;
            mediaHookCallback = HandleMediaKey;
            mediaHook = SetWindowsHookEx(WH_KEYBOARD_LL, mediaHookCallback, GetModuleHandle(null), 0);
            if (mediaHook == IntPtr.Zero) throw new Win32Exception(Marshal.GetLastWin32Error());
        }

        private static void RemoveMediaHook()
        {
            if (mediaHook == IntPtr.Zero) return;
            UnhookWindowsHookEx(mediaHook);
            mediaHook = IntPtr.Zero;
            mediaHookCallback = null;
        }

        private static int RunMediaHookQa()
        {
            InstallMediaHook();
            Emit("{\"event\":\"ready\",\"mediaHook\":true}");
            RemoveMediaHook();
            return 0;
        }

        private static int RunMediaHooks(int parentProcessId)
        {
            InstallMediaHook();
            Emit("{\"event\":\"ready\",\"mediaHook\":true}");
            uint threadId = GetCurrentThreadId();
            if (parentProcessId > 0)
            {
                Thread parentWatcher = new Thread(delegate()
                {
                    try { Process.GetProcessById(parentProcessId).WaitForExit(); }
                    catch { }
                    PostThreadMessage(threadId, WM_QUIT, UIntPtr.Zero, IntPtr.Zero);
                });
                parentWatcher.IsBackground = true;
                parentWatcher.Start();
            }
            try
            {
                NativeMessage message;
                while (GetMessage(out message, IntPtr.Zero, 0, 0) > 0)
                {
                    TranslateMessage(ref message);
                    DispatchMessage(ref message);
                }
            }
            finally
            {
                RemoveMediaHook();
            }
            return 0;
        }

        [STAThread]
        private static int Main(string[] args)
        {
            Console.OutputEncoding = new UTF8Encoding(false);
            try
            {
                if (args.Length == 1 && args[0] == "--devices") return ListDevices();
                if (args.Length == 1 && args[0] == "--asio-drivers") return ListAsioDrivers();
                if (args.Length >= 1 && args[0] == "--media-hooks")
                {
                    int parentProcessId = 0;
                    for (int i = 1; i + 1 < args.Length; i++)
                        if (args[i] == "--parent-pid") int.TryParse(args[i + 1], NumberStyles.Integer, CultureInfo.InvariantCulture, out parentProcessId);
                    return RunMediaHooks(parentProcessId);
                }
                if (args.Length == 1 && args[0] == "--qa-media-hooks") return RunMediaHookQa();
                if (args.Length == 2 && args[0] == "--inspect") return Inspect(args[1]);
                if (args.Length >= 4 && args[0] == "--qa-automix") return RunNativeAutomixQa(args[1], args[2], args[3], args.Length >= 5 ? args[4] : "");
                if (args.Length == 2 && args[0] == "--qa-rate-timeline") return RunNativeRateTimelineQa(args[1]);
                if (args.Length == 2 && args[0] == "--qa-contract") return RunNativeContractQa(args[1]);
                if (args.Length >= 4 && args[0] == "--qa-pitch")
                {
                    double rate, expected;
                    if (!double.TryParse(args[2], NumberStyles.Float, CultureInfo.InvariantCulture, out rate) ||
                        !double.TryParse(args[3], NumberStyles.Float, CultureInfo.InvariantCulture, out expected)) return 2;
                    return RunNativePitchQa(args[1], rate, expected, args.Length >= 5 ? args[4] : "");
                }
                if (args.Length >= 4 && args[0] == "--qa-transients")
                {
                    double rate; int expectedPeaks;
                    if (!double.TryParse(args[2], NumberStyles.Float, CultureInfo.InvariantCulture, out rate) ||
                        !int.TryParse(args[3], NumberStyles.Integer, CultureInfo.InvariantCulture, out expectedPeaks)) return 2;
                    return RunNativeTransientQa(args[1], rate, expectedPeaks, args.Length >= 5 ? args[4] : "");
                }
                if (args.Length >= 4 && args[0] == "--qa-seek")
                {
                    double target, expected;
                    if (!double.TryParse(args[2], NumberStyles.Float, CultureInfo.InvariantCulture, out target) ||
                        !double.TryParse(args[3], NumberStyles.Float, CultureInfo.InvariantCulture, out expected)) return 2;
                    return RunNativeSeekQa(args[1], target, expected, args.Length >= 5 ? args[4] : "");
                }
                if (args.Length >= 1 && args[0] == "--formats")
                    return Formats(args.Length >= 3 && args[1] == "--device" ? args[2] : "default");
                if (args.Length >= 2 && args[0] == "--probe")
                {
                    string probeDevice = args.Length >= 4 && args[2] == "--device" ? args[3] : "default";
                    return Probe(args[1], probeDevice);
                }
                if (args.Length >= 2 && args[0] == "--asio-probe")
                {
                    string driver = args.Length >= 4 && args[2] == "--driver" ? args[3] : "";
                    return ProbeAsio(args[1], driver);
                }
                if (args.Length >= 2 && args[0] == "--play-asio")
                {
                    string driver = args.Length >= 4 && args[2] == "--driver" ? args[3] : "";
                    double start = 0;
                    for (int i = 2; i + 1 < args.Length; i++)
                        if (args[i] == "--start") double.TryParse(args[i + 1], NumberStyles.Float, CultureInfo.InvariantCulture, out start);
                    return PlayAsio(args[1], driver, start);
                }
                if (args.Length >= 1 && args[0] == "--asio-control")
                {
                    string driver = args.Length >= 3 && args[1] == "--driver" ? args[2] : "";
                    return OpenAsioControl(driver);
                }
                if (args.Length >= 2 && args[0] == "--play")
                {
                    string deviceId = args.Length >= 4 && args[2] == "--device" ? args[3] : "default";
                    return Play(args[1], deviceId);
                }
                if (args.Length >= 2 && args[0] == "--play-pcm")
                {
                    string deviceId = "default", ffmpeg = ""; double start = 0, volume = 1; bool deferred = false;
                    for (int i = 2; i + 1 < args.Length; i++)
                    {
                        if (args[i] == "--device") deviceId = args[i + 1];
                        else if (args[i] == "--start") double.TryParse(args[i + 1], NumberStyles.Float, CultureInfo.InvariantCulture, out start);
                        else if (args[i] == "--volume") double.TryParse(args[i + 1], NumberStyles.Float, CultureInfo.InvariantCulture, out volume);
                        else if (args[i] == "--ffmpeg") ffmpeg = args[i + 1];
                    }
                    for (int i = 2; i < args.Length; i++) if (args[i] == "--deferred") deferred = true;
                    return PlayPcm(args[1], deviceId, start, volume, deferred, ffmpeg);
                }
                Emit("{\"event\":\"error\",\"message\":\"参数无效\"}");
                return 2;
            }
            catch (Exception error)
            {
                Emit("{\"event\":\"error\",\"message\":" + Json.Quote(FriendlyError(error)) + "}");
                return 1;
            }
        }

        private static int ListDevices()
        {
            using (MMDeviceEnumerator enumerator = new MMDeviceEnumerator())
            {
                MMDevice defaultDevice = enumerator.GetDefaultAudioEndpoint(DataFlow.Render, Role.Multimedia);
                List<string> entries = new List<string>();
                foreach (MMDevice device in enumerator.EnumerateAudioEndPoints(DataFlow.Render, DeviceState.Active))
                {
                    string mix = "";
                    try { mix = device.AudioClient.MixFormat.ToString(); } catch { }
                    entries.Add("{\"id\":" + Json.Quote(device.ID) + ",\"name\":" + Json.Quote(device.FriendlyName) +
                        ",\"default\":" + (device.ID == defaultDevice.ID ? "true" : "false") + ",\"mix\":" + Json.Quote(mix) + "}");
                }
                Emit("{\"event\":\"devices\",\"devices\":[" + string.Join(",", entries.ToArray()) + "]}");
            }
            return 0;
        }

        private static int ListAsioDrivers()
        {
            string[] drivers = AsioOut.GetDriverNames();
            List<string> values = new List<string>();
            foreach (string driver in drivers) values.Add(Json.Quote(driver));
            Emit("{\"event\":\"asio-drivers\",\"drivers\":[" + string.Join(",", values.ToArray()) + "]}");
            return 0;
        }

        private static int OpenAsioControl(string driver)
        {
            if (string.IsNullOrEmpty(driver)) throw new InvalidOperationException("请选择 DSD 输出驱动");
            using (AsioOut output = new AsioOut(driver)) output.ShowControlPanel();
            Emit("{\"event\":\"control-closed\"}");
            return 0;
        }

        private static int Inspect(string fileName)
        {
            DsdInfo info = DsdReader.Open(fileName);
            Emit("{\"event\":\"inspect\",\"kind\":" + Json.Quote(info.Kind) + ",\"channels\":" + info.Channels +
                ",\"sampleRate\":" + info.SampleRate + ",\"dsdRate\":" + info.DsdRate +
                ",\"dopRate\":" + info.DopRate + ",\"duration\":" + info.Duration.ToString("0.###", CultureInfo.InvariantCulture) + "}");
            return 0;
        }

        private static int Formats(string deviceId)
        {
            using (MMDeviceEnumerator enumerator = new MMDeviceEnumerator())
            using (MMDevice device = FindDevice(enumerator, deviceId))
            {
                List<string> supported = new List<string>();
                foreach (int rate in new int[] { 44100, 48000, 88200, 96000, 176400, 192000, 352800, 384000, 705600, 768000 })
                foreach (int bits in new int[] { 16, 24, 32 })
                {
                    WaveFormat format = new WaveFormatExtensible(rate, bits, 2);
                    try { if (device.AudioClient.IsFormatSupported(AudioClientShareMode.Exclusive, format)) supported.Add(rate + "/" + bits); } catch { }
                }
                Emit("{\"event\":\"formats\",\"device\":" + Json.Quote(device.FriendlyName) +
                    ",\"supported\":" + Json.Quote(string.Join(",", supported.ToArray())) + "}");
            }
            return 0;
        }

        private static int Probe(string fileName, string deviceId)
        {
            DsdInfo info = DsdReader.Open(fileName);
            using (MMDeviceEnumerator enumerator = new MMDeviceEnumerator())
            using (MMDevice device = FindDevice(enumerator, deviceId))
            {
                int wordBytes = SelectWordSize(device, info);
                Emit("{\"event\":\"probe\",\"supported\":" + (wordBytes > 0 ? "true" : "false") +
                    ",\"device\":" + Json.Quote(device.FriendlyName) + ",\"wordSize\":" + (wordBytes * 8) +
                    ",\"dsdRate\":" + info.DsdRate + ",\"dopRate\":" + info.DopRate + "}");
                return wordBytes > 0 ? 0 : 3;
            }
        }

        private static int ProbeAsio(string fileName, string driver)
        {
            if (string.IsNullOrEmpty(driver)) throw new InvalidOperationException("请选择 DSD 输出驱动");
            DsdInfo info = DsdReader.Open(fileName);
            int wordBytes = SelectAsioWordSize(driver, fileName, info);
            Emit("{\"event\":\"asio-probe\",\"supported\":" + (wordBytes > 0 ? "true" : "false") +
                ",\"driver\":" + Json.Quote(driver) + ",\"wordSize\":" + (wordBytes * 8) +
                ",\"dsdRate\":" + info.DsdRate + ",\"dopRate\":" + info.DopRate +
                ",\"detail\":" + Json.Quote(lastAsioError) + "}");
            return wordBytes > 0 ? 0 : 3;
        }

        private static int Play(string fileName, string deviceId)
        {
            DsdInfo info = DsdReader.Open(fileName);
            if (info.Channels != 2) throw new NotSupportedException("当前位流引擎仅支持双声道 DSD");
            if (info.DopRate <= 0 || info.DopRate > 1536000) throw new NotSupportedException("这个 DSD 采样率无法通过当前设备输出");
            using (MMDeviceEnumerator enumerator = new MMDeviceEnumerator())
            using (MMDevice device = FindDevice(enumerator, deviceId))
            {
                int wordBytes = SelectWordSize(device, info);
                if (wordBytes == 0)
                    throw new NotSupportedException("所选设备不接受 DSD" + info.DsdRate + " 的独占位流，请选择支持 DoP 的 USB DAC");
                using (DopWaveProvider provider = new DopWaveProvider(fileName, info, wordBytes, true))
                using (WasapiOut output = new WasapiOut(device, AudioClientShareMode.Exclusive, true, 80))
                {
                    ManualResetEvent finished = new ManualResetEvent(false);
                    output.PlaybackStopped += delegate(object sender, StoppedEventArgs eventArgs) {
                        if (eventArgs.Exception != null)
                            Emit("{\"event\":\"error\",\"message\":" + Json.Quote(FriendlyError(eventArgs.Exception)) + "}");
                        else if (!stopping && provider.Ended)
                            Emit("{\"event\":\"ended\"}");
                        finished.Set();
                    };
                    output.Init(provider);
                    Emit("{\"event\":\"ready\",\"transport\":\"DoP\",\"device\":" + Json.Quote(device.FriendlyName) +
                        ",\"wordSize\":" + (wordBytes * 8) + ",\"dsdRate\":" + info.DsdRate +
                        ",\"sampleRate\":" + info.SampleRate + ",\"duration\":" + info.Duration.ToString("0.###", CultureInfo.InvariantCulture) + "}");
                    output.Play();

                    Thread progress = new Thread(delegate() {
                        while (!finished.WaitOne(350))
                            Emit("{\"event\":\"progress\",\"position\":" + provider.PositionSeconds.ToString("0.###", CultureInfo.InvariantCulture) +
                                ",\"duration\":" + info.Duration.ToString("0.###", CultureInfo.InvariantCulture) + "}");
                    });
                    progress.IsBackground = true;
                    progress.Start();

                    string line;
                    while (!finished.WaitOne(0) && (line = Console.ReadLine()) != null)
                    {
                        if (line == "pause") output.Pause();
                        else if (line == "resume") output.Play();
                        else if (line == "stop") { stopping = true; output.Stop(); break; }
                        else if (line.StartsWith("seek ", StringComparison.Ordinal))
                        {
                            double seconds;
                            if (double.TryParse(line.Substring(5), NumberStyles.Float, CultureInfo.InvariantCulture, out seconds))
                            {
                                bool resume = output.PlaybackState == PlaybackState.Playing;
                                output.Stop();
                                finished.Reset();
                                provider.Seek(seconds);
                                output.Init(provider);
                                if (resume) output.Play();
                            }
                        }
                    }
                    if (!finished.WaitOne(0)) { stopping = true; output.Stop(); }
                    finished.WaitOne(2000);
                }
            }
            return 0;
        }

        private static int PlayPcm(string fileName, string deviceId, double startSeconds, double initialVolume, bool deferred, string ffmpegPath)
        {
            stopping = false;
            using (MMDeviceEnumerator enumerator = new MMDeviceEnumerator())
            using (MMDevice device = FindDevice(enumerator, deviceId))
            {
                int sourceRate, sourceBits, sourceChannels;
                double sourceDuration;
                using (MediaFoundationReader formatReader = new MediaFoundationReader(fileName))
                {
                    sourceRate = formatReader.WaveFormat.SampleRate;
                    sourceBits = formatReader.WaveFormat.BitsPerSample;
                    sourceChannels = formatReader.WaveFormat.Channels;
                    sourceDuration = formatReader.TotalTime.TotalSeconds;
                }
                using (NativeAutomixProvider provider = new NativeAutomixProvider(fileName, sourceRate, startSeconds, ffmpegPath))
                using (WasapiOut output = new WasapiOut(device, AudioClientShareMode.Shared, true, 90))
                {
                    VolumeSampleProvider volumeProvider = new VolumeSampleProvider(provider);
                    volumeProvider.Volume = (float)Math.Max(0, Math.Min(1, initialVolume));
                    IWaveProvider waveProvider = volumeProvider.ToWaveProvider();
                    AudioClockClient playbackClock = null;
                    ulong clockFrequency = 0UL, clockBaseFrames = 0UL;
                    bool outputInitialized = false, playbackStarted = false;
                    Action initializeOutput = delegate() {
                        if (outputInitialized) return;
                        output.Init(waveProvider);
                        FieldInfo audioClientField = typeof(WasapiOut).GetField("audioClient", BindingFlags.Instance | BindingFlags.NonPublic);
                        AudioClient playbackClient = audioClientField == null ? null : audioClientField.GetValue(output) as AudioClient;
                        playbackClock = playbackClient == null ? null : playbackClient.AudioClockClient;
                        clockFrequency = playbackClock == null ? 0UL : playbackClock.Frequency;
                        outputInitialized = true;
                    };
                    Func<long> audibleFrame = delegate() {
                        if (!playbackStarted) return 0;
                        ulong frames = 0, qpc = 0;
                        if (playbackClock == null || clockFrequency == 0 || !playbackClock.GetPosition(out frames, out qpc)) return Math.Max(0, provider.TotalOutputFrames - sourceRate / 10);
                        ulong played = frames >= clockBaseFrames ? frames - clockBaseFrames : 0UL;
                        return Math.Max(0, (long)Math.Round((double)played * sourceRate / clockFrequency));
                    };
                    Func<double> audiblePosition = delegate() { double ignored; return provider.PositionAtFrame(audibleFrame(), out ignored); };
                    ManualResetEvent finished = new ManualResetEvent(false);
                    output.PlaybackStopped += delegate(object sender, StoppedEventArgs eventArgs) {
                        if (eventArgs.Exception != null) Emit("{\"event\":\"error\",\"message\":" + Json.Quote(FriendlyError(eventArgs.Exception)) + "}");
                        else if (!stopping && provider.Ended) Emit("{\"event\":\"ended\"}");
                        else if (!stopping) Emit("{\"event\":\"playback-stopped\",\"position\":" + provider.CurrentPosition.ToString("0.######", CultureInfo.InvariantCulture) +
                            ",\"duration\":" + provider.DurationSeconds.ToString("0.######", CultureInfo.InvariantCulture) + ",\"providerEnded\":" + (provider.Ended ? "true" : "false") + "}");
                        finished.Set();
                    };
                    if (!deferred)
                    {
                        initializeOutput();
                        ulong qpc;
                        if (playbackClock == null || !playbackClock.GetPosition(out clockBaseFrames, out qpc)) clockBaseFrames = 0;
                        playbackStarted = true;
                        output.Play();
                    }
                    Emit("{\"event\":\"ready\",\"transport\":\"WASAPI Shared · Native AutoMix\",\"device\":" + Json.Quote(device.FriendlyName) +
                        ",\"sampleRate\":" + sourceRate + ",\"bits\":" + sourceBits + ",\"channels\":" + sourceChannels +
                        ",\"position\":" + audiblePosition().ToString("0.###", CultureInfo.InvariantCulture) +
                        ",\"duration\":" + sourceDuration.ToString("0.###", CultureInfo.InvariantCulture) +
                        ",\"clock\":\"" + (deferred ? "wasapi-device-pending" : "wasapi-device") + "\",\"clockFrequency\":" + clockFrequency +
                        ",\"latencyMs\":90,\"nativeAutomix\":true,\"seekBeforeInit\":" + (deferred ? "true" : "false") + ",\"deferred\":" + (deferred ? "true" : "false") + "}");
                    Thread progress = new Thread(delegate() {
                        int emitted = 0;
                        while (!finished.WaitOne(playbackStarted && emitted >= 10 ? 100 : 50))
                        {
                            if (!playbackStarted) continue;
                            long frame = audibleFrame();
                            foreach (string json in provider.TakeEvents(frame)) Emit(json);
                            emitted++;
                            double duration;
                            double position = provider.PositionAtFrame(frame, out duration);
                            string memory = emitted % 8 == 0 ? ",\"workingSetMb\":" + WorkingSetJson() : "";
                            Emit("{\"event\":\"progress\",\"position\":" + position.ToString("0.###", CultureInfo.InvariantCulture) +
                                ",\"duration\":" + duration.ToString("0.###", CultureInfo.InvariantCulture) +
                                ",\"transitionActive\":" + (provider.TransitionActive ? "true" : "false") +
                                ",\"clock\":\"wasapi-device\"" + memory + "}");
                        }
                    });
                    progress.IsBackground = true; progress.Start();
                    JavaScriptSerializer serializer = new JavaScriptSerializer { MaxJsonLength = 1048576 };
                    string line;
                    while (!finished.WaitOne(0) && (line = Console.ReadLine()) != null)
                    {
                        if (line == "pause" && outputInitialized) output.Pause();
                        else if (line == "resume" && outputInitialized) output.Play();
                        else if (line == "stop") { stopping = true; if (outputInitialized) output.Stop(); else finished.Set(); break; }
                        else if (line == "cancel-transition") provider.CancelTransition("host-cancelled");
                        else if (line.StartsWith("automix ", StringComparison.Ordinal))
                        {
                            NativeTransitionRequest request = null;
                            try
                            {
                                string json = Encoding.UTF8.GetString(Convert.FromBase64String(line.Substring(8)));
                                request = serializer.Deserialize<NativeTransitionRequest>(json);
                                string armError;
                                if (!provider.Arm(request, out armError)) throw new InvalidOperationException(armError);
                                Emit("{\"event\":\"transition-armed\",\"requestId\":" + Json.Quote(request.requestId) +
                                    ",\"startAt\":" + request.startAt.ToString("0.######", CultureInfo.InvariantCulture) +
                                    ",\"duration\":" + request.duration.ToString("0.######", CultureInfo.InvariantCulture) + "}");
                            }
                            catch (Exception exception)
                            {
                                Emit("{\"event\":\"transition-error\",\"requestId\":" + Json.Quote(request == null ? "" : request.requestId) +
                                    ",\"phase\":\"arm\",\"message\":" + Json.Quote(FriendlyError(exception)) + "}");
                            }
                        }
                        else if (line.StartsWith("start ", StringComparison.Ordinal) && !playbackStarted)
                        {
                            double seconds;
                            if (double.TryParse(line.Substring(6), NumberStyles.Float, CultureInfo.InvariantCulture, out seconds))
                            {
                                provider.Seek(seconds);
                                initializeOutput();
                                ulong qpc;
                                if (playbackClock == null || !playbackClock.GetPosition(out clockBaseFrames, out qpc)) clockBaseFrames = 0;
                                playbackStarted = true;
                                output.Play();
                                Emit("{\"event\":\"started\",\"position\":" + audiblePosition().ToString("0.###", CultureInfo.InvariantCulture) +
                                    ",\"duration\":" + provider.DurationSeconds.ToString("0.###", CultureInfo.InvariantCulture) +
                                    ",\"clock\":\"wasapi-device\",\"clockFrequency\":" + clockFrequency + ",\"seekBeforeInit\":true}");
                            }
                        }
                        else if (line.StartsWith("seek ", StringComparison.Ordinal))
                        {
                            double seconds;
                            if (double.TryParse(line.Substring(5), NumberStyles.Float, CultureInfo.InvariantCulture, out seconds))
                            {
                                provider.Seek(seconds);
                                Emit("{\"event\":\"seeked\",\"position\":" + provider.CurrentPosition.ToString("0.######", CultureInfo.InvariantCulture) +
                                    ",\"duration\":" + provider.DurationSeconds.ToString("0.######", CultureInfo.InvariantCulture) + "}");
                            }
                        }
                        else if (line.StartsWith("volume ", StringComparison.Ordinal))
                        {
                            double volume; if (double.TryParse(line.Substring(7), NumberStyles.Float, CultureInfo.InvariantCulture, out volume))
                                volumeProvider.Volume = (float)Math.Max(0, Math.Min(1, volume));
                        }
                    }
                    if (!finished.WaitOne(0)) { stopping = true; if (outputInitialized) output.Stop(); else finished.Set(); }
                    finished.WaitOne(2000);
                }
            }
            return 0;
        }

        private static int RunNativeRateTimelineQa(string requestJson)
        {
            JavaScriptSerializer serializer = new JavaScriptSerializer { MaxJsonLength = 1048576 };
            NativeTransitionRequest request = serializer.Deserialize<NativeTransitionRequest>(requestJson);
            if (request == null) throw new InvalidOperationException("Invalid native rate timeline request");
            double duration = Math.Max(0.1, request.duration);
            double delay = Math.Max(0, Math.Min(duration, request.incomingDelay));
            double incomingDuration = request.incomingDuration > 0 ? request.incomingDuration : Math.Max(0.1, duration - delay);
            List<double> times = new List<double> { 0, delay, delay + incomingDuration * 0.035, delay + incomingDuration * 0.14, delay + incomingDuration * 0.72, delay + incomingDuration * 0.79, duration };
            List<string> samples = new List<string>();
            bool passed = true;
            double previous = 0;
            for (int index = 0; index < times.Count; index++)
            {
                double time = Math.Max(0, Math.Min(duration, times[index]));
                double rate = NativeAutomixProvider.RateAt(request, time);
                if (double.IsNaN(rate) || double.IsInfinity(rate) || rate < 0.5 || rate > 1.5) passed = false;
                if (index > 0 && time >= delay && rate < 1 && request.playbackRate > 1) passed = false;
                if (index > 0 && time >= delay && rate > 1 && request.playbackRate < 1) passed = false;
                previous = rate;
                double outgoingRate = NativeAutomixProvider.RateAt(request, time, true);
                samples.Add("{\"time\":" + time.ToString("0.######", CultureInfo.InvariantCulture) + ",\"rate\":" + rate.ToString("0.######", CultureInfo.InvariantCulture) +
                    ",\"outgoingRate\":" + outgoingRate.ToString("0.######", CultureInfo.InvariantCulture) + "}");
            }
            if (samples.Count == 0 || previous < 0.5 || previous > 1.5) passed = false;
            Emit("{\"event\":\"qa-rate-timeline\",\"passed\":" + (passed ? "true" : "false") +
                ",\"duration\":" + duration.ToString("0.######", CultureInfo.InvariantCulture) +
                ",\"incomingDelay\":" + delay.ToString("0.######", CultureInfo.InvariantCulture) +
                ",\"incomingDuration\":" + incomingDuration.ToString("0.######", CultureInfo.InvariantCulture) +
                ",\"samples\":[" + string.Join(",", samples.ToArray()) + "]}");
            return passed ? 0 : 1;
        }

        private static int RunNativeContractQa(string requestJson)
        {
            JavaScriptSerializer serializer = new JavaScriptSerializer { MaxJsonLength = 1048576 };
            NativeTransitionRequest request = serializer.Deserialize<NativeTransitionRequest>(requestJson);
            string error = NativeAutomixProvider.ValidateTransitionRequest(request);
            bool passed = string.IsNullOrEmpty(error);
            Emit("{\"event\":\"qa-contract\",\"passed\":" + (passed ? "true" : "false") + ",\"error\":" + Json.Quote(error) + "}");
            return passed ? 0 : 1;
        }

        private static int RunNativeAutomixQa(string firstPath, string secondPath, string thirdPath, string ffmpegPath)
        {
            int sampleRate;
            using (MediaFoundationReader reader = new MediaFoundationReader(firstPath)) sampleRate = reader.WaveFormat.SampleRate;
            using (NativeAutomixProvider provider = new NativeAutomixProvider(firstPath, sampleRate, 0, ffmpegPath))
            {
                Func<string, string, double, NativeTransitionRequest> request = delegate(string id, string filePath, double intro) {
                    double[] fadeOut = new double[256], fadeIn = new double[256], rate = new double[256];
                    for (int index = 0; index < 256; index++)
                    {
                        double progress = index / 255.0;
                        fadeOut[index] = (1 - progress) * 0.88;
                        fadeIn[index] = progress * 0.88;
                        rate[index] = 1 + 0.08 * Math.Sin(Math.PI * progress);
                    }
                    fadeOut[0] = 1; fadeOut[255] = 0; fadeIn[0] = 0; fadeIn[255] = 1;
                    return new NativeTransitionRequest { requestId = id, recipeVersion = NativeAutomixProvider.TransitionRecipeVersion, executorContractVersion = NativeAutomixProvider.TransitionExecutorContractVersion, incomingId = id, incomingPath = filePath, kind = "beatmatch", startAt = provider.CurrentPosition + 0.45,
                        duration = 0.8, incomingDelay = 0.08, incomingDuration = 0.72, introOffset = intro, playbackRate = 1.08, outgoingPlaybackRate = 0.92, maxPlaybackRateShift = 0.08,
                        rateEnvelope = new NativeRateEnvelope { enter = 0.14, settle = 0.72, correction = 0 },
                        curves = new NativeTransitionCurves { fadeOut = fadeOut, fadeIn = fadeIn, playbackRate = rate, outgoingPlaybackRate = rate },
                        limiter = new NativeTransitionLimiter { thresholdDb = -0.2, ratio = 3, kneeDb = 1, attackSeconds = 0.008, releaseSeconds = 0.16 },
                        pitchPreservation = new NativePitchPreservation { enabled = true, required = true, mode = "time-stretch" } };
                };
                string armError; const int handoffTarget = 12; string[] paths = new string[] { firstPath, secondPath, thirdPath };
                if (!provider.Arm(request("leg-1", secondPath, 0.7), out armError)) throw new InvalidOperationException(armError);
                float[] buffer = new float[512];
                int handoffs = 0, starts = 0, blocks = 0;
                double energy = 0, maxDelta = 0, previous = 0;
                bool hasPrevious = false, finite = true;
                List<double> handoffPositions = new List<double>();
                int displaySwitches = 0;
                bool displayed = false, orderedDisplay = true;
                while (blocks++ < sampleRate / 64 * 30)
                {
                    int read = provider.Read(buffer, 0, buffer.Length);
                    if (read <= 0) break;
                    for (int index = 0; index < read; index++)
                    {
                        double value = buffer[index];
                        if (double.IsNaN(value) || double.IsInfinity(value)) finite = false;
                        energy += value * value;
                        if (hasPrevious) maxDelta = Math.Max(maxDelta, Math.Abs(value - previous));
                        previous = value; hasPrevious = true;
                    }
                    foreach (string json in provider.TakeEvents(provider.TotalOutputFrames))
                    {
                        if (json.IndexOf("\"transition-start\"", StringComparison.Ordinal) >= 0) starts++;
                        if (json.IndexOf("\"transition-display\"", StringComparison.Ordinal) >= 0 && !displayed)
                        {
                            displaySwitches++;
                            displayed = true;
                        }
                        if (json.IndexOf("\"handoff\"", StringComparison.Ordinal) >= 0)
                        {
                            orderedDisplay = orderedDisplay && displayed;
                            displayed = false;
                            handoffs++; handoffPositions.Add(provider.CurrentPosition);
                            if (handoffs < handoffTarget)
                            {
                                int nextIndex = (handoffs + 1) % paths.Length;
                                if (!provider.Arm(request("leg-" + (handoffs + 1), paths[nextIndex], 0.6 + nextIndex * 0.05), out armError)) throw new InvalidOperationException(armError);
                            }
                        }
                    }
                    if (handoffs >= handoffTarget && provider.CurrentPosition >= handoffPositions[handoffTarget - 1] + 0.4) break;
                }
                double minimumPosition = handoffPositions.Count == 0 ? 0 : double.MaxValue;
                foreach (double position in handoffPositions) minimumPosition = Math.Min(minimumPosition, position);
                bool passed = handoffs == handoffTarget && starts == handoffTarget && handoffPositions.Count == handoffTarget && minimumPosition > 0.55 && finite && energy > 1e-4;
                Emit("{\"event\":\"qa-automix\",\"passed\":" + (passed ? "true" : "false") + ",\"starts\":" + starts + ",\"handoffs\":" + handoffs +
                    ",\"displaySwitches\":" + displaySwitches + ",\"orderedDisplay\":" + (orderedDisplay ? "true" : "false") +
                    ",\"firstPosition\":" + (handoffPositions.Count > 0 ? handoffPositions[0] : 0).ToString("0.######", CultureInfo.InvariantCulture) +
                    ",\"secondPosition\":" + (handoffPositions.Count > 1 ? handoffPositions[1] : 0).ToString("0.######", CultureInfo.InvariantCulture) +
                    ",\"minimumPosition\":" + minimumPosition.ToString("0.######", CultureInfo.InvariantCulture) +
                    ",\"maxAdjacentDelta\":" + maxDelta.ToString("0.######", CultureInfo.InvariantCulture) + ",\"finite\":" + (finite ? "true" : "false") + "}");
                return passed ? 0 : 4;
            }
        }

        private static int RunNativePitchQa(string filePath, double rate, double expectedFrequency, string ffmpegPath)
        {
            int sampleRate;
            using (MediaFoundationReader reader = new MediaFoundationReader(filePath)) sampleRate = reader.WaveFormat.SampleRate;
            using (TrackSampleSource source = new TrackSampleSource(filePath, sampleRate, 0, true, ffmpegPath, true))
            {
                source.Prime(); source.Rate = rate;
                int targetFrames = sampleRate * 5 / 2, writtenFrames = 0;
                float[] samples = new float[targetFrames * 2], block = new float[2048];
                while (writtenFrames < targetFrames)
                {
                    int wantedFrames = Math.Min(block.Length / 2, targetFrames - writtenFrames);
                    int readFrames = source.Read(block, 0, wantedFrames) ;
                    if (readFrames <= 0) break;
                    Array.Copy(block, 0, samples, writtenFrames * 2, readFrames * 2);
                    writtenFrames += readFrames;
                }
                int skipFrames = Math.Min(writtenFrames / 3, sampleRate / 2), crossings = 0;
                float previous = skipFrames < writtenFrames ? samples[skipFrames * 2] : 0;
                double energy = 0;
                for (int frame = skipFrames + 1; frame < writtenFrames; frame++)
                {
                    float value = samples[frame * 2];
                    if (previous <= 0 && value > 0) crossings++;
                    previous = value; energy += value * value;
                }
                double measuredSeconds = Math.Max(0, writtenFrames - skipFrames) / (double)sampleRate;
                double measuredFrequency = measuredSeconds > 0 ? crossings / measuredSeconds : 0;
                double pitchErrorPercent = expectedFrequency > 0 ? Math.Abs(measuredFrequency - expectedFrequency) / expectedFrequency * 100 : 100;
                double outputSeconds = writtenFrames / (double)sampleRate;
                double tempoRatio = outputSeconds > 0 ? source.PositionSeconds / outputSeconds : 0;
                bool passed = writtenFrames >= sampleRate * 2 && energy > 1e-4 && pitchErrorPercent <= 3.5 && Math.Abs(tempoRatio - rate) <= 0.08;
                Emit("{\"event\":\"qa-pitch\",\"passed\":" + (passed ? "true" : "false") +
                    ",\"rate\":" + rate.ToString("0.######", CultureInfo.InvariantCulture) +
                    ",\"expectedFrequency\":" + expectedFrequency.ToString("0.###", CultureInfo.InvariantCulture) +
                    ",\"measuredFrequency\":" + measuredFrequency.ToString("0.###", CultureInfo.InvariantCulture) +
                    ",\"pitchErrorPercent\":" + pitchErrorPercent.ToString("0.###", CultureInfo.InvariantCulture) +
                    ",\"tempoRatio\":" + tempoRatio.ToString("0.######", CultureInfo.InvariantCulture) +
                    ",\"outputSeconds\":" + outputSeconds.ToString("0.######", CultureInfo.InvariantCulture) + "}");
                return passed ? 0 : 6;
            }
        }

        private static int RunNativeTransientQa(string filePath, double rate, int expectedPeaks, string ffmpegPath)
        {
            int sampleRate; double duration;
            using (MediaFoundationReader reader = new MediaFoundationReader(filePath))
            {
                sampleRate = reader.WaveFormat.SampleRate;
                duration = reader.TotalTime.TotalSeconds;
            }
            using (TrackSampleSource source = new TrackSampleSource(filePath, sampleRate, 0, true, ffmpegPath, true))
            {
                source.Rate = rate;
                source.Prime();
                int capacityFrames = (int)Math.Ceiling((duration / Math.Max(0.5, rate) + 0.25) * sampleRate);
                float[] samples = new float[capacityFrames * 2];
                int writtenFrames = 0;
                while (writtenFrames < capacityFrames)
                {
                    int frames = source.Read(samples, writtenFrames * 2, Math.Min(1024, capacityFrames - writtenFrames));
                    if (frames <= 0) break;
                    writtenFrames += frames;
                }
                List<int> peaks = new List<int>();
                int minimumDistance = Math.Max(1, (int)Math.Round(sampleRate * 0.15 / Math.Max(0.5, rate)));
                for (int pick = 0; pick < expectedPeaks; pick++)
                {
                    int bestFrame = -1; double best = 0;
                    for (int frame = 0; frame < writtenFrames; frame++)
                    {
                        bool tooClose = false;
                        foreach (int existing in peaks) if (Math.Abs(frame - existing) < minimumDistance) { tooClose = true; break; }
                        if (tooClose) continue;
                        double value = Math.Max(Math.Abs(samples[frame * 2]), Math.Abs(samples[frame * 2 + 1]));
                        if (value > best) { best = value; bestFrame = frame; }
                    }
                    if (bestFrame < 0 || best < 0.05) break;
                    peaks.Add(bestFrame);
                }
                int nearFrames = Math.Max(2, (int)Math.Round(sampleRate * 0.0015));
                double totalEnergy = 0, nearEnergy = 0;
                for (int frame = 0; frame < writtenFrames; frame++)
                {
                    double left = samples[frame * 2], right = samples[frame * 2 + 1];
                    double energy = left * left + right * right;
                    totalEnergy += energy;
                    bool near = false;
                    foreach (int peak in peaks) if (Math.Abs(frame - peak) <= nearFrames) { near = true; break; }
                    if (near) nearEnergy += energy;
                }
                double concentration = totalEnergy > 0 ? nearEnergy / totalEnergy : 0;
                bool passed = peaks.Count == expectedPeaks && concentration >= 0.82 && writtenFrames >= sampleRate * 2;
                Emit("{\"event\":\"qa-transients\",\"passed\":" + (passed ? "true" : "false") +
                    ",\"rate\":" + rate.ToString("0.######", CultureInfo.InvariantCulture) +
                    ",\"peaks\":" + peaks.Count + ",\"expectedPeaks\":" + expectedPeaks +
                    ",\"energyConcentration\":" + concentration.ToString("0.######", CultureInfo.InvariantCulture) +
                    ",\"outputSeconds\":" + (writtenFrames / (double)sampleRate).ToString("0.######", CultureInfo.InvariantCulture) + "}");
                return passed ? 0 : 7;
            }
        }

        private static int RunNativeSeekQa(string filePath, double targetSeconds, double expectedFrequency, string ffmpegPath)
        {
            int sampleRate;
            using (MediaFoundationReader reader = new MediaFoundationReader(filePath)) sampleRate = reader.WaveFormat.SampleRate;
            using (NativeAutomixProvider provider = new NativeAutomixProvider(filePath, sampleRate, 0, ffmpegPath))
            {
                provider.Seek(targetSeconds);
                float[] samples = new float[sampleRate * 2];
                int read = provider.Read(samples, 0, samples.Length), crossings = 0;
                float previous = read > 0 ? samples[0] : 0;
                double energy = 0;
                for (int index = 2; index < read; index += 2)
                {
                    float value = samples[index];
                    if (previous <= 0 && value > 0) crossings++;
                    previous = value; energy += value * value;
                }
                double seconds = read / 2.0 / sampleRate, measured = seconds > 0 ? crossings / seconds : 0;
                bool passed = read >= sampleRate && energy > 1e-4 && Math.Abs(measured - expectedFrequency) <= Math.Max(5, expectedFrequency * 0.03) &&
                    Math.Abs(provider.CurrentPosition - (targetSeconds + seconds)) < 0.08;
                Emit("{\"event\":\"qa-seek\",\"passed\":" + (passed ? "true" : "false") +
                    ",\"target\":" + targetSeconds.ToString("0.######", CultureInfo.InvariantCulture) +
                    ",\"position\":" + provider.CurrentPosition.ToString("0.######", CultureInfo.InvariantCulture) +
                    ",\"expectedFrequency\":" + expectedFrequency.ToString("0.###", CultureInfo.InvariantCulture) +
                    ",\"measuredFrequency\":" + measured.ToString("0.###", CultureInfo.InvariantCulture) + "}");
                return passed ? 0 : 5;
            }
        }

        private static int PlayAsio(string fileName, string driver, double startSeconds)
        {
            DsdInfo info = DsdReader.Open(fileName);
            if (info.Channels != 2) throw new NotSupportedException("当前位流引擎仅支持双声道 DSD");
            if (string.IsNullOrEmpty(driver)) throw new InvalidOperationException("请选择 DSD 输出驱动");
            int wordBytes = SelectAsioWordSize(driver, fileName, info);
            if (wordBytes == 0) throw new NotSupportedException("所选驱动不接受 DSD" + info.DsdRate + " 位流");
            using (DopWaveProvider provider = new DopWaveProvider(fileName, info, wordBytes, false))
            using (AsioOut output = new AsioOut(driver))
            {
                if (startSeconds > 0) provider.Seek(startSeconds);
                ManualResetEvent finished = new ManualResetEvent(false);
                output.PlaybackStopped += delegate(object sender, StoppedEventArgs eventArgs) {
                    if (eventArgs.Exception != null)
                        Emit("{\"event\":\"error\",\"message\":" + Json.Quote(FriendlyError(eventArgs.Exception)) + "}");
                    else if (!stopping && provider.Ended)
                        Emit("{\"event\":\"ended\"}");
                    finished.Set();
                };
                output.Init(provider);
                string transport = driver.IndexOf("DSDTranscoder", StringComparison.OrdinalIgnoreCase) >= 0 ? "DSD 位流 · ASIO" : "DSD over ASIO";
                Emit("{\"event\":\"ready\",\"transport\":" + Json.Quote(transport) + ",\"device\":" + Json.Quote(driver) +
                    ",\"wordSize\":" + (wordBytes * 8) + ",\"dsdRate\":" + info.DsdRate +
                    ",\"sampleRate\":" + info.SampleRate + ",\"position\":" + provider.PositionSeconds.ToString("0.###", CultureInfo.InvariantCulture) +
                    ",\"duration\":" + info.Duration.ToString("0.###", CultureInfo.InvariantCulture) + "}");
                output.Play();
                Thread progress = new Thread(delegate() {
                    while (!finished.WaitOne(350))
                        Emit("{\"event\":\"progress\",\"position\":" + provider.PositionSeconds.ToString("0.###", CultureInfo.InvariantCulture) +
                            ",\"duration\":" + info.Duration.ToString("0.###", CultureInfo.InvariantCulture) + "}");
                });
                progress.IsBackground = true;
                progress.Start();
                string line;
                while (!finished.WaitOne(0) && (line = Console.ReadLine()) != null)
                {
                    if (line == "pause") output.Pause();
                    else if (line == "resume") output.Play();
                    else if (line == "stop") { stopping = true; output.Stop(); break; }
                }
                if (!finished.WaitOne(0)) { stopping = true; output.Stop(); }
                finished.WaitOne(2000);
            }
            return 0;
        }

        private static MMDevice FindDevice(MMDeviceEnumerator enumerator, string deviceId)
        {
            if (string.IsNullOrEmpty(deviceId) || deviceId == "default")
                return enumerator.GetDefaultAudioEndpoint(DataFlow.Render, Role.Multimedia);
            foreach (MMDevice device in enumerator.EnumerateAudioEndPoints(DataFlow.Render, DeviceState.Active))
            {
                if (device.ID == deviceId) return device;
                device.Dispose();
            }
            throw new InvalidOperationException("所选音频设备已断开");
        }

        private static int SelectWordSize(MMDevice device, DsdInfo info)
        {
            foreach (int bytes in new int[] { 3, 4 })
            {
                WaveFormat format = new WaveFormatExtensible(info.DopRate, bytes * 8, info.Channels);
                try { if (device.AudioClient.IsFormatSupported(AudioClientShareMode.Exclusive, format)) return bytes; }
                catch { }
            }
            return 0;
        }

        private static int SelectAsioWordSize(string driver, string fileName, DsdInfo info)
        {
            lastAsioError = "";
            foreach (int bytes in new int[] { 3, 4 })
            {
                try
                {
                    using (DopWaveProvider provider = new DopWaveProvider(fileName, info, bytes, false))
                    using (AsioOut output = new AsioOut(driver)) output.Init(provider);
                    return bytes;
                }
                catch (Exception error) { lastAsioError = error.GetType().Name + ": " + error.Message; }
            }
            return 0;
        }

        private static string FriendlyError(Exception error)
        {
            string message = error.Message ?? "未知错误";
            if (message.IndexOf("AUDCLNT_E_DEVICE_IN_USE", StringComparison.OrdinalIgnoreCase) >= 0 ||
                message.IndexOf("0x8889000A", StringComparison.OrdinalIgnoreCase) >= 0)
                return "音频设备正被其他程序独占，请关闭占用后重试";
            if (message.IndexOf("unsupported", StringComparison.OrdinalIgnoreCase) >= 0)
                return "所选设备不支持这首 DSD 的位流采样率";
            return message;
        }
    }
}
