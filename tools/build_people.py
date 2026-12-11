"""Build the passenger models (.glb + texture atlas) from the Citizen NPC pack.

Usage:
  blender -b --python tools/build_people.py -- <citizen_npc_pack.glb> <out_dir>

Source: "Citizen NPC Pack 1 Character Lowpoly Mobile" by 00amza
        https://sketchfab.com/3d-models/citizen-npc-pack-1-character-lowpoly-mobile-711ee48bcf80426bbf98ad01e1b9da1c
        licensed under CC BY 4.0 (http://creativecommons.org/licenses/by/4.0/)

Changes made here: each character's head and body are joined into one mesh, the
arms are lowered from the A-pose (there is no rig), every character is moved so
its feet are at the origin, and the 28 textures are shrunk into one atlas.

Outputs:
  people.glb        14 meshes named Citizen_01 .. Citizen_14, no materials;
                    UVs point into people_atlas.jpg. Y up, 1 unit = 1 m,
                    facing +Z, feet at the origin.
  people_atlas.jpg  2048 x 1024, 8 x 4 tiles of 256 px (sRGB, flipY = false).
"""
import math
import sys

import bpy
import numpy as np
from mathutils import Matrix, Vector

args = sys.argv[sys.argv.index("--") + 1:]
SRC, OUT = args[0], args[1]

ATLAS_W, ATLAS_H = 2048, 1024
COLS, ROWS = 8, 4
TILE = 256
PAD = 3                       # edge pixels repeated around each tile (mipmap bleed)
ARM_TARGET_DEG = 80.0         # arms end up this far below horizontal
SHOULDER_X = 0.165            # shoulder pivot, as a share of a 1.75 m person
SHOULDER_Z = 0.81             # shoulder pivot height, as a share of the height
SCALE = 0.92                  # the pack's people are 1.8-1.9 m; bring them to about 1.7 m


def smoothstep(e0, e1, x):
    t = min(1.0, max(0.0, (x - e0) / (e1 - e0)))
    return t * t * (3 - 2 * t)


def lower_arms(me):
    """Rotate the arm vertices around each shoulder, with a soft edge at the armpit."""
    co = [v.co.copy() for v in me.vertices]
    zs = [c.z for c in co]
    h = max(zs) - min(zs)
    cx = (max(c.x for c in co) + min(c.x for c in co)) / 2
    sx = SHOULDER_X * h / 1.75
    sz = min(zs) + SHOULDER_Z * h
    for side in (1, -1):
        pts = [c for c in co if side * (c.x - cx) > sx]
        if not pts:
            continue
        hand = max(pts, key=lambda c: side * (c.x - cx))
        cur = math.degrees(math.atan2(sz - hand.z, side * (hand.x - cx) - sx))
        delta = math.radians(max(0.0, ARM_TARGET_DEG - cur))
        lim = cur + 12.0
        for v in me.vertices:
            dx = side * (v.co.x - cx) - sx
            dz = sz - v.co.z
            if dx < -0.03:
                continue
            ang = math.degrees(math.atan2(dz, dx))
            w = (1.0 - smoothstep(lim, lim + 18.0, ang)) * smoothstep(-0.03, 0.02, dx)
            if w <= 0:
                continue
            a = delta * w
            # rotate (dx, dz) further downward around the pivot, keep y
            r = math.hypot(dx, dz)
            nang = math.atan2(dz, dx) + a
            ndx, ndz = r * math.cos(nang), r * math.sin(nang)
            v.co.x = cx + side * (sx + ndx)
            v.co.z = sz - ndz
    return round(h, 2)


def image_pixels(img, w, h):
    """The image scaled to w x h, as a float array (h, w, 4), bottom row first."""
    im = img.copy()
    im.scale(w, h)
    px = np.array(im.pixels[:], dtype=np.float32).reshape(h, w, 4)
    bpy.data.images.remove(im)
    return px


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=SRC)
    bpy.context.view_layer.update()

    groups = sorted({o.parent.name for o in bpy.data.objects if o.type == "MESH"})
    atlas = np.zeros((ATLAS_H, ATLAS_W, 4), dtype=np.float32)
    atlas[..., 3] = 1.0
    inner = TILE - 2 * PAD
    tile_of = {}
    out_objs = []
    for gi, gname in enumerate(groups):
        parts = [o for o in bpy.data.objects if o.type == "MESH" and o.parent and o.parent.name == gname]
        for o in parts:
            for slot in o.material_slots:
                m = slot.material
                if m.name in tile_of:
                    continue
                img = next(n.image for n in m.node_tree.nodes if n.type == "TEX_IMAGE")
                t = len(tile_of)
                col, row = t % COLS, t // COLS
                px = image_pixels(img, inner, inner)
                px = np.pad(px, ((PAD, PAD), (PAD, PAD), (0, 0)), mode="edge")
                # atlas rows: row 0 at the top of the image (Blender pixels are bottom-up)
                y0 = ATLAS_H - (row + 1) * TILE
                atlas[y0:y0 + TILE, col * TILE:(col + 1) * TILE] = px
                tile_of[m.name] = (col, row)
        # bake world transforms and remap UVs into the atlas, per face material
        for o in parts:
            o.data.transform(o.matrix_world)
            o.parent = None
            o.matrix_basis = Matrix.Identity(4)
            uv = o.data.uv_layers.active.data
            mats = [s.material.name for s in o.material_slots]
            for p in o.data.polygons:
                col, row = tile_of[mats[p.material_index]]
                for li in p.loop_indices:
                    u, v = uv[li].uv
                    # glTF flips V on export (v_gltf = 1 - v); place in Blender's bottom-up space
                    uv[li].uv = (
                        (col * TILE + PAD + u * inner) / ATLAS_W,
                        1.0 - (row * TILE + PAD + (1.0 - v) * inner) / ATLAS_H,
                    )
        bpy.ops.object.select_all(action="DESELECT")
        for o in parts:
            o.select_set(True)
        bpy.context.view_layer.objects.active = parts[0]
        bpy.ops.object.join()
        ob = bpy.context.view_layer.objects.active
        ob.data.materials.clear()
        name = f"Citizen_{gi + 1:02d}"
        ob.name = name
        ob.data.name = name
        h = lower_arms(ob.data)
        # feet at the origin
        vs = [v.co for v in ob.data.vertices]
        c = Vector(((max(v.x for v in vs) + min(v.x for v in vs)) / 2,
                    (max(v.y for v in vs) + min(v.y for v in vs)) / 2,
                    min(v.z for v in vs)))
        for v in ob.data.vertices:
            v.co = (v.co - c) * SCALE
        ob.location = (0, 0, 0)
        w = max(v.co.x for v in ob.data.vertices) - min(v.co.x for v in ob.data.vertices)
        ob.data.calc_loop_triangles()
        print("CHAR", name, gname, "h", h, "w", round(w, 2), "tris", len(ob.data.loop_triangles))
        out_objs.append(ob)

    for o in [o for o in bpy.data.objects if o not in out_objs]:
        bpy.data.objects.remove(o, do_unlink=True)

    img = bpy.data.images.new("people_atlas", ATLAS_W, ATLAS_H, alpha=False)
    img.pixels = atlas.ravel()
    img.filepath_raw = f"{OUT}/people_atlas.jpg"
    img.file_format = "JPEG"
    scene = bpy.context.scene
    scene.render.image_settings.file_format = "JPEG"
    scene.render.image_settings.color_mode = "RGB"
    scene.render.image_settings.quality = 82
    img.save_render(f"{OUT}/people_atlas.jpg", scene=scene)

    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.export_scene.gltf(filepath=f"{OUT}/people.glb", export_format="GLB", use_selection=True,
                              export_materials="NONE", export_yup=True, export_texcoords=True,
                              export_normals=True)
    print("EXPORTED", len(out_objs), "characters,", len(tile_of), "tiles")


main()
