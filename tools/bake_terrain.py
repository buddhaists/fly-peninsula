"""地形烘焙工具（一般使用者不需要執行，成品已在 assets/）。

用法：pip install numpy pillow scipy && python tools/bake_terrain.py <圖磚快取資料夾>
來源：AWS Terrain Tiles (Terrarium DEM)、Sentinel-2 cloudless 2016 by EOX。
輸出：assets/height.bin（1024x1024 uint16）、assets/albedo.jpg（2048x2048）
1 世界單位 = 半島實際 50 m；小琉球放大 LS 倍並移近，方便同框觀察。
"""
import math, os, sys, urllib.request
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image
from scipy import ndimage as nd

CACHE = sys.argv[1]; OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets')
N = 1024; DX = 0.00048477; DZ = 0.00045147
LC = (22.340, 120.370); LP = (-300, -130); LS = 3.2
PB = (21.865, 22.34, 120.565, 120.935); LB = (22.315, 22.365, 120.345, 120.395)

def txy(lat, lon, z):
    n = 2 ** z
    return (lon + 180) / 360 * n, (1 - np.arcsinh(np.tan(np.radians(lat))) / math.pi) / 2 * n

def fetch(kind, z, x, y):
    f = f'{CACHE}/{kind}_{z}_{x}_{y}'
    if not os.path.exists(f):
        u = (f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png' if kind == 'dem'
             else f'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg')
        d = urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'Mozilla/5.0'}), timeout=30).read()
        open(f, 'wb').write(d)
    return np.asarray(Image.open(f).convert('RGB'), dtype=np.float32)

def mosaic(kind, z, b):
    x0, y0 = map(int, txy(b[1], b[2], z)); x1, y1 = map(int, txy(b[0], b[3], z))
    xy = [(x, y) for y in range(y0, y1 + 1) for x in range(x0, x1 + 1)]
    with ThreadPoolExecutor(6) as e: t = list(e.map(lambda q: fetch(kind, z, *q), xy))
    w = x1 - x0 + 1
    m = np.concatenate([np.concatenate(t[r * w:(r + 1) * w], 1) for r in range(y1 - y0 + 1)], 0)
    if kind == 'dem': m = (m[..., 0] * 256 + m[..., 1] + m[..., 2] / 256 - 32768)[..., None]
    return m, x0, y0, z

def sample(m, lat, lon):
    a, x0, y0, z = m; x, y = txy(lat, lon, z)
    c = [(y - y0) * 256 - .5, (x - x0) * 256 - .5]
    return np.stack([nd.map_coordinates(a[..., k], c, order=1, mode='nearest') for k in range(a.shape[2])], -1)

def grid(n):
    g = (np.arange(n) + .5) / n * N - N / 2
    x, z = np.meshgrid(g, g)
    pen = (22.335 - (z + 512) * DZ, 120.93 + (x - 512) * DX)
    lq = (LC[0] - (z - LP[1]) / LS * DZ, LC[1] + (x - LP[0]) / LS * DX)
    return x, z, pen, lq

def noise(n, s, seed):
    r = np.random.default_rng(seed); o = 0
    for k in range(4):
        a = nd.gaussian_filter(r.standard_normal((n, n)), s / 2 ** k, mode='wrap'); o = o + a / a.std() * .5 ** k
    return o / 1.3

def masks(x, z): return (x > -60) | ((z < -345) & (x > -235)), (np.abs(x - LP[0]) < 165) & (np.abs(z - LP[1]) < 170)

def clean(m):
    l, _ = nd.label(m); s = np.bincount(l.ravel()); s[0] = 0
    return nd.binary_fill_holes(s[l] > 1500)

x, z, pen, lq = grid(N)
mp, ml = masks(x, z)
hp = sample(mosaic('dem', 12, PB), *pen)[..., 0]; hl = sample(mosaic('dem', 14, LB), *lq)[..., 0]
hl = nd.gaussian_filter(hl, 1.6)
land_p = clean((hp > .6) & mp); land_l = clean((hl > .8) & ml)
print('land', land_p.sum(), land_l.sum(), 'max', hp[land_p].max(), hl[land_l].max())
h = np.full((N, N), -16., np.float32)
dp, dl = nd.distance_transform_edt(~land_p), nd.distance_transform_edt(~land_l)
nz = noise(N, 9, 1)
sea = -(.2 + dp * .1 + np.clip(dp - 25, 0, None) * .1)
reef = np.where(dl < 15, -.12 - .62 * dl / 15 + nz * .16 * np.clip(dl / 4, 0, 1), -.74 - (dl - 15) * .2)
h = np.clip(np.maximum(sea, reef), -16, -.1)
ip, il = nd.distance_transform_edt(land_p), nd.distance_transform_edt(land_l)
h = np.where(land_p, np.maximum(hp * 1.5 / 50, np.minimum(1., .25 + ip * .11)), h)
h = np.where(land_l, np.maximum(hl * LS * 1.4 / 50, np.minimum(1.4, .3 + il * .13)), h)
np.clip((h + 20) / 64 * 65535, 0, 65535).astype('<u2').tofile(f'{OUT}/height.bin')

M = 2048
x, z, pen, lq = grid(M)
sp = sample(mosaic('sat', 13, PB), *pen); sl = sample(mosaic('sat', 14, LB), *lq)
def up(a): return nd.zoom(a.astype(np.float32), 2, order=1)
al, ap = up(land_l), up(land_p); dl2, dp2 = up(dl), up(dp)
n1, n2 = noise(M, 7, 2), noise(M, 2.5, 3)
def tone(c):
    c = np.clip(c / 255, 0, 1) ** .74; g = c.mean(-1, keepdims=True)
    return np.clip(g + (c - g) * 1.22, 0, 1) * np.array([1.03, 1.03, .92])
lp_, ll_ = tone(sp), tone(sl)
sand = np.array([.80, .72, .55]); coral = np.array([.46, .42, .30]); deep = np.array([.07, .20, .24])
def bed(d, w, rocky):
    t = np.clip(d / w, 0, 1)[..., None]; r = np.clip(n1 * .9 + n2 * .35 + rocky, 0, 1)[..., None]
    return (sand * (1 - r) + coral * r) * (1 - t) + deep * t
isl = (x < -90) & (z > -338)
sea = np.where(isl[..., None], bed(dl2, 60, .35), bed(dp2, 45, .0))
w = np.clip(nd.gaussian_filter(np.maximum(al, ap), .8), 0, 1)[..., None]
col = np.where(isl[..., None], ll_, lp_) * (1 + n2[..., None] * .035)
col = np.where((np.maximum(al, ap) > .5)[..., None], col, sea)
ed = up(np.where(land_l, il, ip)); 
blue = np.clip((col[..., 2] - col[..., 0]) * 9, 0, 1) * isl * (ed < 16) * (np.maximum(al, ap) > .5)
col = col * (1 - blue[..., None]) + (sand * .8 + np.array([.02, .06, -.02])) * blue[..., None]
beach = (np.clip(1.25 - ed / np.where(isl, 6.5 + n1 * 2, 2.6), 0, 1) * (np.maximum(al, ap) > .5) * .75)[..., None]
col = col * (1 - beach) + sand * beach
Image.fromarray((np.clip(col, 0, 1) * 255).astype(np.uint8)).save(f'{OUT}/albedo.jpg', quality=86, optimize=True)
