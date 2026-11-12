import { Socket } from 'node:net';

export class ClamAvScanner {
  private readonly socket = new Socket();
  private connected: Promise<void> | undefined;

  constructor(
    private readonly host: string,
    private readonly port: number,
  ) {}

  async write(chunk: Uint8Array): Promise<void> {
    await this.connect();
    const length = Buffer.allocUnsafe(4);
    length.writeUInt32BE(chunk.byteLength);
    await this.writeBuffer(length);
    await this.writeBuffer(chunk);
  }

  async finish(): Promise<'clean' | 'infected' | 'unavailable'> {
    try {
      await this.connect();
      await this.writeBuffer(Buffer.alloc(4));
      const response = await new Promise<string>((resolve, reject) => {
        this.socket.once('data', (data: Buffer) => resolve(data.toString('utf8')));
        this.socket.once('error', reject);
        this.socket.once('close', () => reject(new Error('Scanner closed connection')));
      });
      this.socket.destroy();
      return /: OK(?:\s|\0)*$/i.test(response) ? 'clean' : 'infected';
    } catch {
      this.socket.destroy();
      return 'unavailable';
    }
  }

  private async connect(): Promise<void> {
    if (!this.connected) {
      this.connected = new Promise<void>((resolve, reject) => {
        this.socket.once('error', reject);
        this.socket.connect(this.port, this.host, () => resolve());
      }).then(async () => this.writeBuffer(Buffer.from('zINSTREAM\0')));
    }
    await this.connected;
  }

  private writeBuffer(data: Uint8Array): Promise<void> {
    return new Promise((resolve, reject) => {
      this.socket.write(data, (error) => (error ? reject(error) : resolve()));
    });
  }
}
