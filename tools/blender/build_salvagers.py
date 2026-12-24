"""Build the salvager and hero GLB files with Blender's Python module.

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
import geo
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from hero import HEROES
from fruit import FRUIT

HEROES = {**HEROES, **FRUIT}

MAKERS = {**SALVAGERS, **HEROES}

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'tools', 'models-raw')


def corners(b, mesh, rays=40, reach=.11, dark=.52):
    """Heroes only: how much open air each vertex sees, so folds, collars and straps carry soft shade of their own."""
    tree = BVHTree.FromPolygons([Vector(p) for p in b.verts], b.faces)
    k = np.arange(rays) + .5
    up, turn = 1 - 2 * k / rays, k * np.pi * (1 + 5 ** .5)
    ball = [Vector((np.cos(t) * np.sqrt(1 - z * z), np.sin(t) * np.sqrt(1 - z * z), z)) for z, t in zip(up, turn)]
    out = []
    for vert in mesh.vertices:
        n, seen, total = vert.normal, 0.0, 0.0
        at = vert.co + n * .0025
        for d in ball:
            c = d.dot(n)
            if c <= .05:
                continue
            total += c
            hit = tree.ray_cast(at, d, reach)
            seen += c if hit[0] is None else c * (hit[3] / reach) ** 1.3
        out.append(dark + (1 - dark) * min(1, seen / total * 1.12) if total else 1.0)
    return out


def build(name):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    hero, b = name in HEROES, Builder()
    geo.DETAIL = 0.72 if hero else .60
    MAKERS[name](b)

    data = bpy.data.armatures.new('Skeleton')
    rig = bpy.data.objects.new('Rig', data)
    bpy.context.collection.objects.link(rig)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode='EDIT')
    for bone, (head, tail, parent) in getattr(MAKERS[name], 'bones', skeleton)().items():
        e = data.edit_bones.new(bone)
        e.head, e.tail = head, tail
        if parent:
            e.parent = data.edit_bones[parent]
    bpy.ops.object.mode_set(mode='OBJECT')

    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([tuple(p) for p in b.verts], [], b.faces)
    colour = mesh.color_attributes.new('Colour', 'FLOAT_COLOR', 'CORNER')
    uv = mesh.uv_layers.new(name='Style')          # u: outline width, v: glow
    mesh.color_attributes.active_color = colour
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    air = corners(b, mesh) if hero else None
    colour, uv = mesh.color_attributes['Colour'], mesh.uv_layers['Style']   # BMesh replaced the layers
    for poly in mesh.polygons:
        lit = b.shades[poly.index]
        for i, li in enumerate(poly.loop_indices):
            vi = mesh.loops[li].vertex_index
            k = (1 - (1 - air[vi]) * b.airs[poly.index] if air and not b.glow[poly.index] else 1.0) * (lit[b.faces[poly.index].index(vi)] if lit else 1.0)
            colour.data[li].color = (*np.minimum(b.colours[poly.index] * k, 1), 1)
            uv.data[li].uv = (b.outline[vi], b.glow[poly.index])
        poly.use_smooth = True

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


for n in [a for a in sys.argv[1:] if a in MAKERS] or MAKERS:
    build(n)
