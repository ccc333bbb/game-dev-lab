"""抓 Poly Haven（CC0）模型的幾何（glTF + bin，1k）。只取網格，貼圖用自己的材質層。用法：python -I fetch_models.py <輸出> <id…>"""
import sys, os, json, urllib.request
UA = {'User-Agent': 'cc0-asset-fetch/1.0'}; get = lambda u: urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=120).read()
out = sys.argv[1]
for i in sys.argv[2:]:
    d = f'{out}/{i}'; os.makedirs(d, exist_ok=True); g = json.loads(get(f'https://api.polyhaven.com/files/{i}'))['gltf']['1k']['gltf']; open(f'{d}/m.gltf', 'wb').write(get(g['url']))
    for k, v in g['include'].items():
        if k.endswith('.bin'): p = os.path.normpath(f'{d}/{k}'); assert p.startswith(os.path.normpath(d)); os.makedirs(os.path.dirname(p), exist_ok=True); open(p, 'wb').write(get(v['url']))
    print(i, sum(os.path.getsize(os.path.join(r, f)) for r, _, fs in os.walk(d) for f in fs) >> 10, 'KB', flush=True)
