"""主角外掛裝備（蓑衣、斗笠）與配色表輸出。用法：python gear.py <輸出資料夾> <colors.json>"""
import sys, os, json
sys.path.insert(0, os.path.dirname(__file__))
import build as B, mh, parts as T, head as H, glb
out, js = sys.argv[1:3]
q = B.HEAD['hero']; r = T.Rig(mh.Body(*B.BODY['hero'])); ps = B.dress('hero', r); h = H.Head(r, q['p']); ps += h.parts() + h.style(q['hair'], pin=True, seed=1)
for name, extra in (('gear_suoyi', B.suoyi(r)), ('gear_douli', h.douli())):
    m = B.assemble(r, extra); j, par, R, P = B.skeleton(r, h); m['name'] = name; glb.write(f'{out}/{name}.glb', [m], j, par, R, P, {'pelvisScale': r.b.pelvis_scale, 'height': r.b.height}); print(name, len(m['pos']))
json.dump({k: [v[n] for n in B.PAL] for k, v in B.COLORS.items()}, open(js, 'w'), ensure_ascii=False, separators=(',', ':'))
