"""Build the four salvager GLB files with Blender's Python module.

    python tools/blender/build_salvagers.py [name ...]

Needs `pip install bpy==5.0.1 numpy` on Python 3.11, or run inside Blender 5.
Run `node tools/compress-models.mjs` afterwards for Meshopt compression.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy  # must load before bmesh
import bmesh
from body import skeleton
from geo import Builder
from outfits import SALVAGERS

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'tools', 'models-raw')


def build(name):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    b = Builder()
    SALVAGERS[name](b)

    data = bpy.data.armatures.new('Skeleton')
    rig = bpy.data.objects.new('Rig', data)
    bpy.context.collection.objects.link(rig)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode='EDIT')
    for bone, (head, tail, parent) in skeleton().items():
        e = data.edit_bones.new(bone)
        e.head, e.tail = head, tail
        if parent:
            e.parent = data.edit_bones[parent]
    bpy.ops.object.mode_set(mode='OBJECT')

    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([tuple(p) for p in b.verts], [], b.faces)
    colour = mesh.color_attributes.new('Colour', 'FLOAT_COLOR', 'CORNER')
    uv = mesh.uv_layers.new(name='Style')          # u: outline width, v: glow
    for poly in mesh.polygons:
        for li in poly.loop_indices:
            colour.data[li].color = (*b.colours[poly.index], 1)
            uv.data[li].uv = (b.outline[mesh.loops[li].vertex_index], b.glow[poly.index])
        poly.use_smooth = True
    mesh.color_attributes.active_color = colour
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    for bone in {k for w in b.weights for k in w}:
        obj.vertex_groups.new(name=bone)
    for i, w in enumerate(b.weights):
        for bone, k in w.items():
            obj.vertex_groups[bone].add([i], float(k), 'REPLACE')
    obj.parent = rig
    obj.modifiers.new('Armature', 'ARMATURE').object = rig
    mesh.materials.append(bpy.data.materials.new('Salvager'))

    os.makedirs(OUT, exist_ok=True)
    path = os.path.join(OUT, name + '.glb')
    bpy.ops.export_scene.gltf(filepath=path, export_yup=True, export_animations=False, export_vertex_color='ACTIVE',
                              export_all_vertex_colors=False, export_def_bones=False, export_skins=True, export_leaf_bone=False)
    print(f'BUILT {name}: {b.triangles()} triangles, {len(data.bones)} bones, {os.path.getsize(path) // 1024} KB')


for n in [a for a in sys.argv[1:] if a in SALVAGERS] or SALVAGERS:
    build(n)
