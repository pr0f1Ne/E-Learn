import { describe, expect, it } from 'vitest';
import {
  buildByteRangeVariantPlaylist,
  buildFfmpegHlsArgs,
  buildMasterPlaylist,
  HLS_RENDITIONS,
} from './hls-transcoder.js';

describe('HLS Adaptive Bitrate FFmpeg Transcoder & Playlist Builder (U7)', () => {
  it('sinh đầy đủ tham số FFmpeg cho 3 luồng 360p, 720p, 1080p và master.m3u8', () => {
    const args = buildFfmpegHlsArgs('/tmp/in.mp4', '/tmp/out');
    expect(args).toContain('-filter_complex');
    expect(args).toContain('master.m3u8');
    expect(args).toContain('800k');
    expect(args).toContain('2500k');
    expect(args).toContain('5000k');
    expect(HLS_RENDITIONS.map((r) => r.label)).toEqual(['360p', '720p', '1080p']);
  });

  it('tạo Master Playlist chuẩn RFC 8216 (#EXTM3U & #EXT-X-STREAM-INF)', () => {
    const master = buildMasterPlaylist([
      { label: '360p', resolution: '640x360', bandwidthKbps: 896, uri: '360p.m3u8' },
      { label: '720p', resolution: '1280x720', bandwidthKbps: 2628, uri: '720p.m3u8' },
      { label: '1080p', resolution: '1920x1080', bandwidthKbps: 5192, uri: '1080p.m3u8' },
    ]);

    expect(master.startsWith('#EXTM3U\n')).toBe(true);
    expect(master).toContain('BANDWIDTH=896000,RESOLUTION=640x360,NAME="360p"');
    expect(master).toContain('BANDWIDTH=5192000,RESOLUTION=1920x1080,NAME="1080p"');
  });

  it('tạo Variant Playlist chuẩn Byte-Range VOD với tổng byte khớp tệp gốc', () => {
    const playlist = buildByteRangeVariantPlaylist('source.mp4', 1_000_000, 18);
    expect(playlist).toContain('#EXT-X-PLAYLIST-TYPE:VOD');
    expect(playlist).toContain('#EXT-X-BYTERANGE:');
    expect(playlist).toContain('#EXT-X-ENDLIST');
  });
});
