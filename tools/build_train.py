"""Build game-ready train cars (.glb) from the Shapr3D train body STL.

Usage:
  blender -b --python tools/build_train.py -- <src.stl> <out_dir>

Outputs:
  train_lead.glb    先頭車 (cab at +X). Use rotated 180deg around Y for the tail car.
  train_middle.glb  中間車 (gangways at both ends, pantograph)

Coordinate system in the exported glTF (three.js): Y up, length along X,
1 unit = 1 m, origin = car center on the rail top.
Door leaves are separate nodes named Door_<side><n>_<A|B>; slide them along X
(A toward +X, B toward -X, about 0.65 m) to open; they slide into the wall.
"""
import sys
import math
import bpy
import bmesh
from mathutils import Vector, Matrix

args = sys.argv[sys.argv.index("--") + 1:]
SRC, OUT = args[0], args[1]

# ---- source layout (STL units, mm of a 1/100 model) ----------------------
Y_END = 194.257          # rear end face of the source body
MID = 98.5               # center of the roof unit; middle car mirrors around it
DOOR_W, DOOR_Z0, DOOR_Z1 = 15.0, 10.2, 34.2
WIN_Z0, WIN_Z1 = 22.2, 30.6
DOOR_WIN_Z0, DOOR_WIN_Z1 = 21.0, 32.0
STRIPE_Z0, STRIPE_Z1 = 16.5, 18.5
WALL = {"R": (14.5, 15.5), "L": (-15.5, -14.5)}   # x-extent of each wall slab
SCALE = 0.1              # 1/100 model in mm -> real metres

LAYOUT = {
    # door starts (y) and windows (y0, y1); every one is a copy of the original
    "lead": {
        "doors": [16.0, 65.0, 114.0, 163.0],
        "all_windows": [(4.0, 8.5), (38.0, 57.0), (87.0, 106.0), (136.0, 155.0), (185.5, 190.0)],
    },
    "middle": {
        "doors": [16.0, 65.0, 114.0, 163.0],
        "all_windows": [(7.0, 11.5), (38.0, 57.0), (87.0, 106.0), (136.0, 155.0), (185.5, 190.0)],
    },
}

COLORS = {
    "Body":      ((0.78, 0.80, 0.82, 1), 0.6, 0.35),
    "Stripe":    ((0.18, 0.49, 0.36, 1), 0.0, 0.5),
    "Glass":     ((0.06, 0.09, 0.12, 1), 0.2, 0.08),
    "Door":      ((0.80, 0.82, 0.84, 1), 0.6, 0.3),
    "Under":     ((0.16, 0.17, 0.19, 1), 0.3, 0.7),
    "Seat":      ((0.24, 0.36, 0.54, 1), 0.0, 0.8),
    "Rubber":    ((0.10, 0.10, 0.11, 1), 0.0, 0.9),
    "Pantograph": ((0.23, 0.25, 0.27, 1), 0.5, 0.5),
    "Headlight": ((1.0, 0.96, 0.85, 1), 0.0, 0.2),
    "Taillight": ((0.9, 0.08, 0.06, 1), 0.0, 0.3),
}


def material(name):
    m = bpy.data.materials.get(name)
    if m:
        return m
    color, metal, rough = COLORS[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    p = m.node_tree.nodes["Principled BSDF"]
    p.inputs["Base Color"].default_value = color
    p.inputs["Metallic"].default_value = metal
    p.inputs["Roughness"].default_value = rough
    if name in ("Headlight", "Taillight"):
        p.inputs["Emission Color"].default_value = color
        p.inputs["Emission Strength"].default_value = 3.0
    m.diffuse_color = color
    return m


def set_mat(obj, name):
    obj.data.materials.clear()
    obj.data.materials.append(material(name))


def box(name, x0, x1, y0, y1, z0, z1, mat):
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co = Vector((
            x0 if v.co.x < 0 else x1,
            y0 if v.co.y < 0 else y1,
            z0 if v.co.z < 0 else z1,
        ))
    bm.to_mesh(me)
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    set_mat(ob, mat)
    return ob


def cylinder_x(name, cx, cy, cz, r, half_len, mat, seg=20):
    """Cylinder with its axis along X (wheels, axles)."""
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r, radius2=r, depth=half_len * 2)
    bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / 2, 3, "Y"))
    bmesh.ops.translate(bm, verts=bm.verts, vec=(cx, cy, cz))
    bm.to_mesh(me)
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    set_mat(ob, mat)
    return ob


def rounded(ob, radius=1.0):
    """Round the corners of a window cutter (edges running through the wall)."""
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    edges = [e for e in bm.edges if abs((e.verts[0].co - e.verts[1].co).normalized().x) > 0.99]
    bmesh.ops.bevel(bm, geom=edges, offset=radius, segments=4, affect="EDGES", profile=0.5)
    bm.to_mesh(ob.data)
    return ob


def cut(target, cutters):
    """Boolean-difference every cutter out of target, then delete the cutters."""
    if not cutters:
        return
    for c in cutters:
        mod = target.modifiers.new("cut", "BOOLEAN")
        mod.operation = "DIFFERENCE"
        mod.solver = "EXACT"
        mod.object = c
        bpy.context.view_layer.objects.active = target
        bpy.ops.object.modifier_apply(modifier=mod.name)
    for c in cutters:
        bpy.data.objects.remove(c, do_unlink=True)


def join(objs, name):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    ob.name = name
    return ob


# ---------------------------------------------------------------------------
def load_source():
    """Import the STL and split it into named parts."""
    bpy.ops.wm.stl_import(filepath=SRC)
    src = bpy.context.selected_objects[0]
    bm = bmesh.new()
    bm.from_mesh(src.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    bm.to_mesh(src.data)
    bpy.context.view_layer.objects.active = src
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.separate(type="LOOSE")
    bpy.ops.object.mode_set(mode="OBJECT")

    parts = {}
    for o in [o for o in bpy.context.scene.objects if o.type == "MESH"]:
        xs = [v.co.x for v in o.data.vertices]
        ys = [v.co.y for v in o.data.vertices]
        x0, x1, y0, y1 = min(xs), max(xs), min(ys), max(ys)
        if x0 > 14 and y1 - y0 > 150:
            o.name = "WallR"
        elif x1 < -14.4 and y1 - y0 > 150:
            o.name = "WallL"
        elif x1 < -14.9 and y1 - y0 < 20:
            o.name = "DoorPanel"          # the original door, split into two leaves later
        elif 80 < y0 and y1 < 120 and min(v.co.z for v in o.data.vertices) > 38:
            o.name = "RoofUnit"
        elif y1 - y0 > 150:
            o.name = "Shell"
        else:
            o.name = "FrontDetail"
        parts[o.name] = o
    for o in parts.values():
        set_mat(o, "Body")
    return parts


def mirror_rear_half(parts):
    """Middle car: drop the cab half and mirror the plain rear half onto it."""
    for name in ("Shell", "FrontDetail"):
        o = parts[name]
        if name == "FrontDetail":
            bpy.data.objects.remove(o, do_unlink=True)
            parts.pop(name)
            continue
        bm = bmesh.new()
        bm.from_mesh(o.data)
        geom = bm.verts[:] + bm.edges[:] + bm.faces[:]
        bmesh.ops.bisect_plane(bm, geom=geom, plane_co=(0, MID, 0), plane_no=(0, 1, 0), clear_inner=True)
        mirrored = bmesh.ops.duplicate(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:])
        mverts = [g for g in mirrored["geom"] if isinstance(g, bmesh.types.BMVert)]
        for v in mverts:
            v.co.y = 2 * MID - v.co.y
        mfaces = [g for g in mirrored["geom"] if isinstance(g, bmesh.types.BMFace)]
        bmesh.ops.reverse_faces(bm, faces=mfaces)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-3)
        bm.to_mesh(o.data)
        o.data.update()


DOOR_SRC = 16.0                      # start of the original door (source y)
SEAM = 23.95                         # center seam of the original door panel
DOOR_WIN_A = (18.6, 22.6)            # door windows of the original left door
DOOR_WIN_B = (25.8, 29.8)


def bm_of(ob):
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    return bm


def mesh_object(name, bm, mat="Body"):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    set_mat(ob, mat)
    return ob


def clip_y(bm, y0, y1):
    geom = bm.verts[:] + bm.edges[:] + bm.faces[:]
    bmesh.ops.bisect_plane(bm, geom=geom, plane_co=(0, y0, 0), plane_no=(0, 1, 0), clear_inner=True)
    geom = bm.verts[:] + bm.edges[:] + bm.faces[:]
    bmesh.ops.bisect_plane(bm, geom=geom, plane_co=(0, y1, 0), plane_no=(0, 1, 0), clear_outer=True)


def slab_from_pieces(src, pieces, name):
    """Copy y-ranges of the source wall to new places and weld them together.

    Each piece is (y0, y1, dy, mirror): source range y0..y1 moved by dy, or,
    when mirror is set, reflected around MID (used for a plain end wall).
    """
    out = bmesh.new()
    for (y0, y1, dy, mirror) in pieces:
        bm = bm_of(src)
        clip_y(bm, y0, y1)
        if mirror:
            for v in bm.verts:
                v.co.y = 2 * MID - v.co.y
            bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
        else:
            for v in bm.verts:
                v.co.y += dy
        tmp = bpy.data.meshes.new("tmp")
        bm.to_mesh(tmp)
        out.from_mesh(tmp)
        bpy.data.meshes.remove(tmp)
    bmesh.ops.remove_doubles(out, verts=out.verts, dist=1e-3)
    return mesh_object(name, out)


def mirrored_x(ob, name):
    bm = bm_of(ob)
    for v in bm.verts:
        v.co.x = -v.co.x
    bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
    return mesh_object(name, bm)


def flip_x(ob):
    bm = bm_of(ob)
    for v in bm.verts:
        v.co.x = -v.co.x
    bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
    bm.to_mesh(ob.data)


def half(ob, y, keep_below, name):
    bm = bm_of(ob)
    geom = bm.verts[:] + bm.edges[:] + bm.faces[:]
    bmesh.ops.bisect_plane(bm, geom=geom, plane_co=(0, y, 0), plane_no=(0, 1, 0),
                           clear_outer=keep_below, clear_inner=not keep_below)
    return mesh_object(name, bm, "Door")


def copy_moved(ob, name, dy):
    bm = bm_of(ob)
    for v in bm.verts:
        v.co.y += dy
    return mesh_object(name, bm, "Door")


def set_mat_all(ob, mat, keep=None):
    """After a join, give every face `mat` except faces already using `keep`."""
    mats = [m.name for m in ob.data.materials]
    if mat not in mats:
        ob.data.materials.append(material(mat))
        mats.append(mat)
    idx = mats.index(mat)
    for p in ob.data.polygons:
        if keep is None or mats[p.material_index] != keep:
            p.material_index = idx


def build(kind):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for m in list(bpy.data.materials):
        bpy.data.materials.remove(m)
    parts = load_source()
    if kind == "middle":
        mirror_rear_half(parts)
    lay = LAYOUT[kind]
    y_start = 2 * MID - Y_END if kind == "middle" else 0.0
    y_stop = Y_END
    objs = list(parts.values())

    # 1. walls: reassemble the original left wall from exact copies of its own
    #    door and window sections; the right wall is its mirror image ----------
    src_wall = parts.pop("WallL")
    bpy.data.objects.remove(parts.pop("WallR"), do_unlink=True)
    if kind == "lead":
        head = [(0.0 - 5, 15.5, 0.0, False)]          # cab end, small window, as is
    else:
        head = [(191.0, Y_END, 0.0, True),            # plain end, mirrored to the front
                (3.0, 9.5, 3.0, False),               # small window -> 7..11.5
                (32.5, 35.5, -20.0, False)]           # plain wall 12.5..15.5
    pieces = head + [
        (15.5, 64.5, 0.0, False),                     # door + window (original spot)
        (15.5, 64.5, 49.0, False),
        (15.5, 64.5, 98.0, False),
        (15.5, 32.5, 147.0, False),                   # 4th door
        (32.5, 37.5, 147.0, False),                   # plain wall
        (3.0, 9.5, 181.5, False),                     # small window -> 185.5..190
        (191.0, Y_END + 5, 0.0, False),               # rear end
    ]
    wall_l = slab_from_pieces(src_wall, pieces, "WallL")
    wall_r = mirrored_x(wall_l, "WallR")
    bpy.data.objects.remove(src_wall, do_unlink=True)
    objs += [wall_l, wall_r]

    # 2. glass behind every window, stripe along the sides --------------------
    for side, sgn in (("L", 1), ("R", -1)):
        g0, g1 = sorted((sgn * -14.45, sgn * -14.35))
        for i, (w0, w1) in enumerate(lay["all_windows"]):
            objs.append(box(f"Glass{side}{i}", g0, g1, w0 - 0.5, w1 + 0.5, WIN_Z0 - 0.5, WIN_Z1 + 0.5, "Glass"))
        s0, s1 = sorted((sgn * -15.58, sgn * -15.5))
        stripe = box(f"Stripe{side}", s0, s1, y_start + 1.0, y_stop - 0.6, STRIPE_Z0, STRIPE_Z1, "Stripe")
        cut(stripe, [box("c", s0 - 1, s1 + 1, d - 0.2, d + DOOR_W + 0.6, DOOR_Z0 - 1, DOOR_Z1 + 1, "Body")
                     for d in lay["doors"]])
        objs.append(stripe)

    # 3. door leaves: the original door panel, cut at its center seam ---------
    panel = parts.pop("DoorPanel")
    leaf_a = half(panel, SEAM, keep_below=True, name="leafA")
    leaf_b = half(panel, SEAM, keep_below=False, name="leafB")
    bpy.data.objects.remove(panel, do_unlink=True)
    doors = []
    for side in ("L", "R"):
        for n, d in enumerate(lay["doors"], start=1):
            dy = d - DOOR_SRC
            for leaf, src_leaf, win in (("A", leaf_a, DOOR_WIN_A), ("B", leaf_b, DOOR_WIN_B)):
                ob = copy_moved(src_leaf, f"Door_{side}{n}_{leaf}", dy)
                g = box(ob.name + "_Glass", -14.95, -14.9, win[0] + dy - 0.3, win[1] + dy + 0.3,
                        DOOR_WIN_Z0 - 0.3, DOOR_WIN_Z1 + 0.3, "Glass")
                ob = join([ob, g], ob.name)
                set_mat_all(ob, "Door", keep="Glass")
                if side == "R":
                    flip_x(ob)
                doors.append(ob)
    for o in (leaf_a, leaf_b):
        bpy.data.objects.remove(o, do_unlink=True)

    # 4. interior long seats between doors ------------------------------------
    edges = [y_start + 12.0] + [v for d in lay["doors"] for v in (d, d + DOOR_W)] + [y_stop - 3.0]
    spans = [(edges[i] + 1.0, edges[i + 1] - 1.0) for i in range(0, len(edges), 2)]
    seats = []
    for (a, b) in spans:
        if b - a < 4:
            continue
        for side in ("R", "L"):
            inner = WALL[side][0] if side == "R" else WALL[side][1]
            x0, x1 = (inner - 4.5, inner - 0.2) if side == "R" else (inner + 0.2, inner + 4.5)
            seats.append(box("Seat", x0, x1, a, b, 12.15, 15.0, "Seat"))
            bx0, bx1 = (inner - 1.2, inner - 0.2) if side == "R" else (inner + 0.2, inner + 1.2)
            seats.append(box("Seat", bx0, bx1, a, b, 15.0, 20.5, "Seat"))
    objs.append(join(seats, "Seats"))

    # 5. bogies, wheels and underfloor equipment ------------------------------
    under = []
    length = y_stop - y_start
    for bc in (y_start + length * 0.15, y_stop - length * 0.15):
        under.append(box("Bogie", -11, 11, bc - 13, bc + 13, 3.0, 7.5, "Under"))
        under.append(box("Bogie", -4, 4, bc - 3, bc + 3, 7.5, 10.0, "Under"))
        for ay in (bc - 10.5, bc + 10.5):
            for wx in (-5.4, 5.4):
                under.append(cylinder_x("Wheel", wx, ay, 4.3, 4.3, 0.6, "Under"))
            under.append(cylinder_x("Axle", 0, ay, 4.3, 0.9, 5.4, "Under"))
    eq0, eq1 = y_start + length * 0.15 + 16, y_stop - length * 0.15 - 16
    n_eq = 4
    step = (eq1 - eq0) / n_eq
    for i in range(n_eq):
        h = 3.5 if i % 2 == 0 else 2.6
        under.append(box("Equip", -11, 11, eq0 + i * step + 0.8, eq0 + (i + 1) * step - 0.8, 10.0 - h, 10.0, "Under"))
    objs.append(join(under, "Underfloor"))

    # 6. ends: gangway hoods, coupler, lights, pantograph ---------------------
    ends = []
    rear_ends = [("rear", y_stop)] if kind == "lead" else [("rear", y_stop), ("front", y_start)]
    for which, y in rear_ends:
        s = 1 if which == "rear" else -1
        ends.append(box("Gangway", -5, 5, min(y, y + s * 1.5), max(y, y + s * 1.5), 11.5, 33.5, "Rubber"))
        ends.append(box("Coupler", -1.5, 1.5, min(y, y + s * 2.5), max(y, y + s * 2.5), 6.5, 9.0, "Under"))
    objs.append(join(ends, "Ends"))

    if kind == "lead":
        for x in (-11.5, 9.0):
            objs.append(box("Headlight", x, x + 2.5, -1.35, -0.9, 13.0, 15.0, "Headlight"))
        for x in (-11.5, 9.0):
            objs.append(box("Taillight", x, x + 2.5, -1.35, -0.9, 15.6, 16.8, "Taillight"))
        objs.append(box("FrontCoupler", -1.5, 1.5, -2.5, 0.0, 6.5, 9.0, "Under"))
        g = box("GlassFront", -14.0, 14.0, 0.3, 0.4, 20.0, 34.0, "Glass")
        objs.append(g)
    else:
        py = y_start + 26.0
        pan = [
            box("PanBase", -5, 5, py - 4, py + 4, 40.0, 41.0, "Pantograph"),
            box("PanArm", -0.4, 0.4, py - 3.5, py + 0.4, 41.0, 41.6, "Pantograph"),
        ]
        a1 = box("PanArmLow", -0.35, 0.35, py - 3.5, py + 4.5, 40.8, 41.4, "Pantograph")
        a1.rotation_euler = (math.radians(28), 0, 0)
        a1.location = (0, 0, 0)
        a2 = box("PanArmUp", -0.3, 0.3, py - 4.0, py + 4.0, 44.6, 45.1, "Pantograph")
        a2.rotation_euler = (math.radians(-28), 0, 0)
        for a in (a1, a2):
            # rotate around its own middle
            c = sum((Vector(v) for v in [a.data.vertices[i].co for i in range(8)]), Vector()) / 8
            a.data.transform(Matrix.Translation(-c))
            a.location = c
        bpy.context.view_layer.update()
        pan += [a1, a2, box("PanHead", -7.5, 7.5, py - 0.5, py + 0.5, 47.0, 47.6, "Pantograph")]
        for p in pan:
            bpy.context.view_layer.objects.active = p
            p.select_set(True)
        bpy.ops.object.select_all(action="DESELECT")
        for p in pan:
            p.select_set(True)
        bpy.context.view_layer.objects.active = pan[0]
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
        objs.append(join(pan, "Pantograph"))

    # 7. merge the static body, orient for three.js, export -------------------
    body_parts = [o for o in bpy.context.scene.objects if o.type == "MESH" and o.name.split(".")[0] in ("Shell", "WallR", "WallL", "RoofUnit", "FrontDetail")]
    body = join(body_parts, "Body")
    statics = [o for o in bpy.context.scene.objects if o.type == "MESH" and not o.name.startswith("Door_")]

    root = bpy.data.objects.new("TrainCar_" + kind.capitalize(), None)
    bpy.context.scene.collection.objects.link(root)
    center_y = (y_start + y_stop) / 2
    # move to center, then rotate so the front (low y) points to +X, scale to metres
    xf = Matrix.Scale(SCALE, 4) @ Matrix.Rotation(math.pi / 2, 4, "Z") @ Matrix.Translation((0, -center_y, 0))
    for o in statics + doors:
        o.data.transform(xf @ o.matrix_world)
        o.matrix_world = Matrix.Identity(4)
        # origin at each part's own center, so doors slide from their closed spot
        c = sum((v.co for v in o.data.vertices), Vector()) / len(o.data.vertices)
        if o.name.startswith("Door_"):
            o.data.transform(Matrix.Translation(-c))
            o.location = c
        o.parent = root

    bpy.ops.object.select_all(action="SELECT")
    path = f"{OUT}/train_{kind}.glb"
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True,
                              export_apply=True, export_yup=True)
    tris = 0
    for o in bpy.context.scene.objects:
        if o.type == "MESH":
            o.data.calc_loop_triangles()
            tris += len(o.data.loop_triangles)
    print("EXPORTED", path, "tris", tris, "doors", len(doors))


for k in ("lead", "middle"):
    build(k)
