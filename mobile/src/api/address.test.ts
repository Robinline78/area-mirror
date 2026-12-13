import { parseServerAddress } from './address';

test.each([
  ['  http://192.168.1.10:3000/  ', 'http://192.168.1.10:3000'],
  ['http://10.0.2.2:3000', 'http://10.0.2.2:3000'],
  ['http://172.16.0.5:3000', 'http://172.16.0.5:3000'],
  ['http://LOCALHOST:3000', 'http://localhost:3000'],
  ['http://[::1]:3000', 'http://[::1]:3000'],
  ['https://example.com/api//', 'https://example.com/api'],
])('accepte %j', (input, address) => {
  expect(parseServerAddress(input)).toEqual({ ok: true, address });
});

test.each([
  ['', 'empty'],
  ['192.168.1.10:3000', 'scheme'],
  ['ftp://example.com', 'scheme'],
  ['http://exa mple.com', 'invalid'],
  ['http://user:pw@192.168.1.10', 'credentials'],
  ['http://192.168.1.10/?x=1', 'query'],
])('refuse %j', (input, error) => {
  expect(parseServerAddress(input)).toEqual({ ok: false, error });
});

test.each([
  'http://example.com',
  'http://8.8.8.8:3000',
  'http://172.32.0.1',
  'http://192.168.1.10.nip.io',
  'http://localhost.evil.com',
])('exige https:// hors du réseau local : %j', (input) => {
  expect(parseServerAddress(input)).toEqual({ ok: false, error: 'https-required' });
});

test("ne se laisse pas tromper par une IP écrite en hexadécimal", () => {
  expect(parseServerAddress('http://0xC0.0xA8.1.10')).toEqual({
    ok: true,
    address: 'http://192.168.1.10',
  });
});
