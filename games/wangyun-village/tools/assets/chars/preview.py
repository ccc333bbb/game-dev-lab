import bpy, numpy as np, math, sys
import addon_utils
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True); addon_utils.enable('cycles', default_set=True)
def mesh(name, v, faces, color=(0.8, 0.6, 0.5), smooth=True, vcol=None, rough=0.7):
    """遊戲座標（Y 上）→ Blender（Z 上）。"""
    v = np.asarray(v); m = bpy.data.meshes.new(name); m.from_pydata(np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1).tolist(), [], [list(map(int, f)) for f in faces]); m.update()
    o = bpy.data.objects.new(name, m); bpy.context.scene.collection.objects.link(o)
    if smooth: m.polygons.foreach_set('use_smooth', [True] * len(m.polygons))
    mt = bpy.data.materials.new(name); mt.use_nodes = True; b = mt.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*color, 1); b.inputs['Roughness'].default_value = rough
    if vcol is not None:
        a = m.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.concatenate([vcol, np.ones((len(v), 1))], 1).astype(np.float32).ravel()); n = mt.node_tree.nodes.new('ShaderNodeVertexColor'); n.layer_name = 'Col'; mt.node_tree.links.new(n.outputs[0], b.inputs['Base Color'])
    m.materials.append(mt); return o
def render(path, eye, look, fov=30, size=(700, 900), spp=24):
    s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.device = 'CPU'; s.cycles.samples = spp; s.cycles.use_denoising = True; s.cycles.max_bounces = 3
    s.render.resolution_x, s.render.resolution_y = size; s.view_settings.view_transform = 'Standard'
    if not s.world: s.world = bpy.data.worlds.new('w'); s.world.use_nodes = True; s.world.node_tree.nodes['Background'].inputs[0].default_value = (0.55, 0.62, 0.7, 1); s.world.node_tree.nodes['Background'].inputs[1].default_value = 0.7
    if 'sun' not in bpy.data.objects: l = bpy.data.lights.new('sun', 'SUN'); l.energy = 3.2; l.angle = 0.08; o = bpy.data.objects.new('sun', l); o.rotation_euler = (math.radians(50), 0, math.radians(35)); s.collection.objects.link(o)
    from mathutils import Vector
    c = bpy.data.cameras.new('c'); c.angle = math.radians(fov); o = bpy.data.objects.new('c', c); s.collection.objects.link(o); E = Vector((eye[0], -eye[2], eye[1])); L = Vector((look[0], -look[2], look[1])); o.location = E; o.rotation_euler = (L - E).to_track_quat('-Z', 'Y').to_euler(); s.camera = o
    s.render.filepath = path; s.render.image_settings.file_format = 'JPEG' if path.endswith('jpg') else 'PNG'; bpy.ops.render.render(write_still=True)
