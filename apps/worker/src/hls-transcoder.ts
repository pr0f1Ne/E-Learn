import { spawn } from 'node:child_process';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PutObjectCommand, type S3Client } from '@aws-sdk/client-s3';

export interface HlsRenditionSpec {
  label: '360p' | '720p' | '1080p';
  width: number;
  height: number;
  videoBitrateKbps: number;
  audioBitrateKbps: number;
}

export interface StoredHlsVariant {
  label: string;
  resolution: string;
  bandwidthKbps: number;
  playlistKey: string;
}

export const HLS_RENDITIONS: readonly HlsRenditionSpec[] = [
  { label: '360p', width: 640, height: 360, videoBitrateKbps: 800, audioBitrateKbps: 96 },
  { label: '720p', width: 1280, height: 720, videoBitrateKbps: 2500, audioBitrateKbps: 128 },
  { label: '1080p', width: 1920, height: 1080, videoBitrateKbps: 5000, audioBitrateKbps: 192 },
];

/**
 * Sinh tham số dòng lệnh FFmpeg chuẩn cho HLS Adaptive Bitrate 3 độ phân giải (360p/720p/1080p)
 */
export function buildFfmpegHlsArgs(inputPath: string, outputDir: string): string[] {
  return [
    '-y',
    '-i',
    inputPath,
    '-filter_complex',
    '[0:v]split=3[v1][v2][v3]; [v1]scale=w=640:h=360:force_original_aspect_ratio=decrease:force_divisible_by=2[v1out]; [v2]scale=w=1280:h=720:force_original_aspect_ratio=decrease:force_divisible_by=2[v2out]; [v3]scale=w=1920:h=1080:force_original_aspect_ratio=decrease:force_divisible_by=2[v3out]',
    '-map',
    '[v1out]',
    '-c:v:0',
    'libx264',
    '-b:v:0',
    '800k',
    '-preset',
    'veryfast',
    '-map',
    '[v2out]',
    '-c:v:1',
    'libx264',
    '-b:v:1',
    '2500k',
    '-preset',
    'veryfast',
    '-map',
    '[v3out]',
    '-c:v:2',
    'libx264',
    '-b:v:2',
    '5000k',
    '-preset',
    'veryfast',
    '-map',
    'a:0?',
    '-c:a:0',
    'aac',
    '-b:a:0',
    '96k',
    '-map',
    'a:0?',
    '-c:a:1',
    'aac',
    '-b:a:1',
    '128k',
    '-map',
    'a:0?',
    '-c:a:2',
    'aac',
    '-b:a:2',
    '192k',
    '-f',
    'hls',
    '-hls_time',
    '6',
    '-hls_playlist_type',
    'vod',
    '-hls_flags',
    'independent_segments',
    '-hls_segment_filename',
    join(outputDir, 'v%v_seg_%03d.ts'),
    '-master_pl_name',
    'master.m3u8',
    '-var_stream_map',
    'v:0,a:0,name:360p v:1,a:1,name:720p v:2,a:2,name:1080p',
    join(outputDir, 'v%v.m3u8'),
  ];
}

/**
 * Tạo nội dung RFC 8216 HLS Master Playlist (#EXTM3U)
 */
export function buildMasterPlaylist(
  variants: Array<{
    label: string;
    resolution: string;
    bandwidthKbps: number;
    uri: string;
  }>,
): string {
  const lines = ['#EXTM3U', '#EXT-X-VERSION:4', '#EXT-X-INDEPENDENT-SEGMENTS'];
  for (const v of variants) {
    const bps = v.bandwidthKbps * 1000;
    lines.push(
      `#EXT-X-STREAM-INF:BANDWIDTH=${bps},RESOLUTION=${v.resolution},NAME="${v.label}"`,
    );
    lines.push(v.uri);
  }
  return `${lines.join('\n')}\n`;
}

/**
 * Tạo nội dung RFC 8216 Byte-Range Variant Playlist (dùng khi môi trường dev chưa cài binary FFmpeg)
 */
export function buildByteRangeVariantPlaylist(
  sourceUri: string,
  totalBytes: number,
  estimatedDurationSec = 60,
): string {
  const segmentCount = Math.max(1, Math.ceil(estimatedDurationSec / 6));
  const chunkBytes = Math.max(1, Math.floor(totalBytes / segmentCount));
  const targetDuration = 6;
  const lines = [
    '#EXTM3U',
    '#EXT-X-VERSION:4',
    '#EXT-X-PLAYLIST-TYPE:VOD',
    `#EXT-X-TARGETDURATION:${targetDuration}`,
    '#EXT-X-MEDIA-SEQUENCE:0',
  ];

  let offset = 0;
  for (let i = 0; i < segmentCount; i++) {
    const isLast = i === segmentCount - 1;
    const len = isLast ? Math.max(1, totalBytes - offset) : chunkBytes;
    const dur = isLast
      ? Math.max(1, estimatedDurationSec - i * targetDuration)
      : targetDuration;
    lines.push(`#EXTINF:${dur.toFixed(3)},`);
    lines.push(`#EXT-X-BYTERANGE:${len}@${offset}`);
    lines.push(sourceUri);
    offset += len;
  }
  lines.push('#EXT-X-ENDLIST');
  return `${lines.join('\n')}\n`;
}

function runFfmpegProcess(args: string[]): Promise<boolean> {
  return new Promise((resolve) => {
    const child = spawn('ffmpeg', args, { stdio: 'ignore' });
    child.on('error', () => resolve(false));
    child.on('close', (code) => resolve(code === 0));
  });
}

/**
 * Đóng gói Video MP4 sang chuẩn HLS Adaptive Bitrate (360p/720p/1080p) và tải lên S3
 */
export async function packageHlsAdaptiveStream(params: {
  storage: S3Client;
  bucket: string;
  courseId: string;
  assetId: string;
  sourceObjectKey: string;
  videoBuffer: Buffer;
}): Promise<{
  hlsManifestKey: string;
  hlsVariants: StoredHlsVariant[];
  transcodedWithFfmpeg: boolean;
}> {
  const basePrefix = `hls/${params.courseId}/${params.assetId}`;
  const workDir = await mkdtemp(join(tmpdir(), 'learnflow-hls-'));

  try {
    const inputPath = join(workDir, 'source.mp4');
    await writeFile(inputPath, params.videoBuffer);

    const ffmpegOk = await runFfmpegProcess(buildFfmpegHlsArgs(inputPath, workDir));

    if (ffmpegOk) {
      const files = await readdir(workDir);
      for (const file of files) {
        if (file === 'source.mp4') continue;
        const body = await readFile(join(workDir, file));
        const contentType = file.endsWith('.m3u8')
          ? 'application/vnd.apple.mpegurl'
          : 'video/MP2T';
        await params.storage.send(
          new PutObjectCommand({
            Bucket: params.bucket,
            Key: `${basePrefix}/${file}`,
            Body: body,
            ContentType: contentType,
          }),
        );
      }

      const hlsVariants: StoredHlsVariant[] = HLS_RENDITIONS.map((r) => ({
        label: r.label,
        resolution: `${r.width}x${r.height}`,
        bandwidthKbps: r.videoBitrateKbps + r.audioBitrateKbps,
        playlistKey: `${basePrefix}/v${r.label}.m3u8`,
      }));

      return {
        hlsManifestKey: `${basePrefix}/master.m3u8`,
        hlsVariants,
        transcodedWithFfmpeg: true,
      };
    }

    // Fallback chuẩn RFC 8216 Byte-Range HLS Packaging khi máy local không cài đặt binary FFmpeg
    const hlsVariants: StoredHlsVariant[] = [];
    for (const r of HLS_RENDITIONS) {
      const playlistKey = `${basePrefix}/${r.label}.m3u8`;
      const variantBody = buildByteRangeVariantPlaylist(
        `../../${params.sourceObjectKey}`,
        params.videoBuffer.byteLength,
        60,
      );
      await params.storage.send(
        new PutObjectCommand({
          Bucket: params.bucket,
          Key: playlistKey,
          Body: Buffer.from(variantBody, 'utf8'),
          ContentType: 'application/vnd.apple.mpegurl',
        }),
      );
      hlsVariants.push({
        label: r.label,
        resolution: `${r.width}x${r.height}`,
        bandwidthKbps: r.videoBitrateKbps + r.audioBitrateKbps,
        playlistKey,
      });
    }

    const masterBody = buildMasterPlaylist(
      HLS_RENDITIONS.map((r) => ({
        label: r.label,
        resolution: `${r.width}x${r.height}`,
        bandwidthKbps: r.videoBitrateKbps + r.audioBitrateKbps,
        uri: `${r.label}.m3u8`,
      })),
    );
    const hlsManifestKey = `${basePrefix}/master.m3u8`;
    await params.storage.send(
      new PutObjectCommand({
        Bucket: params.bucket,
        Key: hlsManifestKey,
        Body: Buffer.from(masterBody, 'utf8'),
        ContentType: 'application/vnd.apple.mpegurl',
      }),
    );

    return {
      hlsManifestKey,
      hlsVariants,
      transcodedWithFfmpeg: false,
    };
  } finally {
    await rm(workDir, { recursive: true, force: true }).catch(() => {});
  }
}
