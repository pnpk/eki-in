"""Build game-ready train cars (.glb) from the short Shapr3D train STL.

Usage:
  blender -b --python tools/build_train.py -- <train_mini.stl> <out_dir>

Outputs:
  train_lead.glb    先頭車 (cab at +X). Use rotated 180deg around Y for the tail car.
  train_middle.glb  中間車: the plain rear half of the lead car, mirrored onto the front.

Coordinate system in the exported glTF (three.js): Y up, length along X,
1 unit = 1 m, origin = car center on the rail top (door sills 1.1 m above it).
Door leaves are separate nodes named Door_<side><n>_<A|B> (L = +Z side, R = -Z,
n = 1..4 from the +X end). Each is one leaf: to open it, step it 0.13 m into
the car, then slide it 0.5 m along X (A toward +X, B toward -X).
"""
import math
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

args = sys.argv[sys.argv.index("--") + 1:]
SRC, OUT = args[0], args[1]

# ---- source layout (STL units, mm of a 1/100 model) ----------------------
CX = 0.51                 # mirror plane between the walls (left -12.0, right 13.02)
MID = 33.5                # middle of the car (body runs y -1..68)
Y_FRONT, Y_REAR = -1.0, 68.0
RAIL_Z = -11.0            # rail top: door sills (z 0) sit 1.1 m above it
WALL_OUT_L, WALL_IN_L = -12.0, -10.98
DOOR_Z1 = 19.0            # door openings run z 0..19
WINDOWS = [(13.5, 20.5), (30.5, 37.5), (46.5, 53.5)]
WIN_Z0, WIN_Z1 = 8.5, 17.5
STRIPE_Z0, STRIPE_Z1 = 6.4, 7.6
SCALE = 0.1               # 1/100 model in mm -> real metres

COLORS = {
    "Body":      ((0.78, 0.80, 0.82, 1), 0.6, 0.35),
    "Stripe":    ((0.18, 0.49, 0.36, 1), 0.0, 0.5),
    "Glass":     ((0.06, 0.09, 0.12, 1), 0.2, 0.08),
    "Door":      ((0.80, 0.82, 0.84, 1), 0.6, 0.3),
    "Under":     ((0.16, 0.17, 0.19, 1), 0.3, 0.7),
    "Rubber":    ((0.10, 0.10, 0.11, 1), 0.0, 0.9),
    "Interior":  ((0.11, 0.12, 0.14, 1), 0.0, 0.9),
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


def set_mats(obj, names):
    obj.data.materials.clear()
    for n in names:
        obj.data.materials.append(material(n))


def link(name, bm, mats):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    set_mats(ob, mats)
    return ob


def box(name, x0, x1, y0, y1, z0, z1, mat):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co = Vector((x0 if v.co.x < 0 else x1, y0 if v.co.y < 0 else y1, z0 if v.co.z < 0 else z1))
    return link(name, bm, [mat])


def cylinder_x(name, cx, cy, cz, r, half_len, mat, seg=16):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r, radius2=r, depth=half_len * 2)
    bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / 2, 3, "Y"))
    bmesh.ops.translate(bm, verts=bm.verts, vec=(cx, cy, cz))
    return link(name, bm, [mat])


def bm_of(ob):
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    return bm


def mirrored(ob, name, axis, plane):
    """A copy of ob reflected across the plane axis = plane, with the same materials."""
    bm = bm_of(ob)
    for v in bm.verts:
        v.co[axis] = 2 * plane - v.co[axis]
    bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
    return link(name, bm, [m.name for m in ob.data.materials])


def join(objs, name):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    ob.name = name
    return ob


def cut(target, cutters):
    """Boolean-difference every cutter out of target, then delete the cutters."""
    for c in cutters:
        mod = target.modifiers.new("cut", "BOOLEAN")
        mod.operation = "DIFFERENCE"
        mod.solver = "EXACT"
        mod.object = c
        bpy.context.view_layer.objects.active = target
        bpy.ops.object.modifier_apply(modifier=mod.name)
    for c in cutters:
        bpy.data.objects.remove(c, do_unlink=True)


def y_range(ob):
    ys = [v.co.y for v in ob.data.vertices]
    return min(ys), max(ys)


def mirror_rear_half(ob):
    """Drop the cab half and put a mirror image of the rear half in its place."""
    bm = bm_of(ob)
    geom = bm.verts[:] + bm.edges[:] + bm.faces[:]
    bmesh.ops.bisect_plane(bm, geom=geom, plane_co=(0, MID, 0), plane_no=(0, 1, 0), clear_inner=True)
    dup = bmesh.ops.duplicate(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:])
    for g in dup["geom"]:
        if isinstance(g, bmesh.types.BMVert):
            g.co.y = 2 * MID - g.co.y
    bmesh.ops.reverse_faces(bm, faces=[g for g in dup["geom"] if isinstance(g, bmesh.types.BMFace)])
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-3)
    bm.to_mesh(ob.data)


def open_right_doors(ob, doors_y):
    """Remove the right wall (both skins and the engraving) inside each door opening."""
    bm = bm_of(ob)
    x_min = 2 * CX - WALL_IN_L - 0.1
    for (y0, y1) in doors_y:
        for co, no in (((0, y0, 0), (0, 1, 0)), ((0, y1, 0), (0, 1, 0)), ((0, 0, DOOR_Z1), (0, 0, 1))):
            geom = bm.verts[:] + bm.edges[:] + bm.faces[:]
            bmesh.ops.bisect_plane(bm, geom=geom, plane_co=co, plane_no=no)
        inside = []
        for f in bm.faces:
            c = f.calc_center_median()
            if c.x > x_min and y0 < c.y < y1 and c.z < DOOR_Z1:
                inside.append(f)
        bmesh.ops.delete(bm, geom=inside, context="FACES")
    bm.to_mesh(ob.data)


# ---------------------------------------------------------------------------
def load_source():
    """Import the STL and split it into its loose parts."""
    bpy.ops.wm.stl_import(filepath=SRC)
    src = bpy.context.selected_objects[0]
    bm = bm_of(src)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    bm.to_mesh(src.data)
    bpy.context.view_layer.objects.active = src
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.separate(type="LOOSE")
    bpy.ops.object.mode_set(mode="OBJECT")

    parts = {"DoorPanel": []}
    for o in [o for o in bpy.context.scene.objects if o.type == "MESH"]:
        vs = [v.co for v in o.data.vertices]
        x1 = max(v.x for v in vs)
        y0, y1 = min(v.y for v in vs), max(v.y for v in vs)
        z0, z1 = min(v.z for v in vs), max(v.z for v in vs)
        if x1 < -11.8 and y1 - y0 < 6:
            o.name = "DoorPanel"
            set_mats(o, ["Door"])
            parts["DoorPanel"].append(o)        # the original left doors
            continue
        if z0 > 24:
            o.name, mat = "RoofUnit", "Body"
        elif z1 <= 0.01 and y1 < 3:
            o.name, mat = "Skirt", "Under"
        elif z1 <= 0.01:
            o.name, mat = "Underfloor", "Under"
        else:
            o.name, mat = "Shell", "Body"
        set_mats(o, [mat])
        parts[o.name] = o
    parts["DoorPanel"].sort(key=lambda o: y_range(o)[0])
    return parts


def build(kind):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for m in list(bpy.data.materials):
        bpy.data.materials.remove(m)
    parts = load_source()
    shell = parts["Shell"]
    panels = parts.pop("DoorPanel")

    if kind == "middle":
        mirror_rear_half(shell)
        bpy.data.objects.remove(parts.pop("Skirt"), do_unlink=True)
        for o in panels[:2]:
            bpy.data.objects.remove(o, do_unlink=True)
        rear = panels[2:]
        panels = [mirrored(o, "DoorPanel", 1, MID) for o in reversed(rear)] + rear
    doors_y = [y_range(o) for o in panels]

    # 1. the right wall only has engraved door outlines: open it up there ----
    #    (a boolean wrecks this shell, which has a few non-manifold edges, so
    #    split the faces along the opening and delete what falls inside)
    open_right_doors(shell, doors_y)
    xr_in, xr_out = 2 * CX - WALL_IN_L, 2 * CX - WALL_OUT_L
    jambs = []
    for (y0, y1) in doors_y:
        jambs += [box("Jamb", xr_in, xr_out, y0 - 0.05, y0, 0.0, DOOR_Z1, "Body"),
                  box("Jamb", xr_in, xr_out, y1, y1 + 0.05, 0.0, DOOR_Z1, "Body"),
                  box("Jamb", xr_in, xr_out, y0, y1, DOOR_Z1, DOOR_Z1 + 0.05, "Body")]
    shell = join([shell] + jambs, "Shell")

    # 2. door leaves: the original left doors (glass behind their windows),
    #    and their mirror images on the right ----------------------------------
    doors = []
    for n, (panel, (y0, y1)) in enumerate(zip(panels, doors_y), start=1):
        leaf = "A" if n <= 2 else "B"        # front pair slides to +X, rear pair to -X
        glass = box("g", -11.87, -11.85, y0 + 0.1, y1 - 0.1, 8.0, 18.2, "Glass")
        left = join([panel, glass], f"Door_L{n}_{leaf}")
        doors += [left, mirrored(left, f"Door_R{n}_{leaf}", 0, CX)]

    # 3. glass behind every window, a stripe along each side ------------------
    objs = []
    for i, (w0, w1) in enumerate(WINDOWS):
        g = box(f"GlassL{i}", -11.62, -11.52, w0 - 0.3, w1 + 0.3, WIN_Z0 - 0.3, WIN_Z1 + 0.3, "Glass")
        objs += [g, mirrored(g, f"GlassR{i}", 0, CX)]
    y_start = Y_FRONT + 5.5 if kind == "lead" else 2 * MID - Y_REAR + 0.5   # lead: clear of the cab door
    stripe = box("StripeL", WALL_OUT_L - 0.06, WALL_OUT_L, y_start, Y_REAR - 0.5, STRIPE_Z0, STRIPE_Z1, "Stripe")
    cut(stripe, [box("c", WALL_OUT_L - 1, WALL_OUT_L + 1, y0 - 0.3, y1 + 0.3, -1, 20, "Body") for (y0, y1) in doors_y])
    objs += [stripe, mirrored(stripe, "StripeR", 0, CX)]

    # a dark lining just inside the walls: what shows through an open door,
    # and where the leaves disappear to when they slide open
    y_in0 = Y_FRONT + 0.3 if kind == "lead" else 2 * MID - Y_REAR + 0.1
    objs.append(box("Interior", WALL_IN_L + 0.08, 2 * CX - WALL_IN_L - 0.08, y_in0, Y_REAR - 0.1, 0.05, 20.5, "Interior"))

    # 4. bogies and wheels (the model stops at the floor) ----------------------
    under = []
    for bc in (9.0, 58.0):
        under.append(box("Bogie", CX - 9.0, CX + 9.0, bc - 6.0, bc + 6.0, -8.6, -5.8, "Under"))
        for ay in (bc - 3.6, bc + 3.6):
            for wx in (CX - 8.6, CX + 8.6):
                under.append(cylinder_x("Wheel", wx, ay, RAIL_Z + 2.4, 2.4, 0.5, "Under"))
    objs.append(join(under, "Bogies"))

    # 5. ends: gangway hood at every plain end, lights on the cab -------------
    ends = [(Y_REAR, 1)] if kind == "lead" else [(Y_REAR, 1), (2 * MID - Y_REAR, -1)]
    hoods = []
    for y, s in ends:
        hoods.append(box("Gangway", CX - 5.0, CX + 5.0, min(y, y + s * 1.5), max(y, y + s * 1.5), 1.0, 19.0, "Rubber"))
        hoods.append(box("Coupler", CX - 1.2, CX + 1.2, min(y, y + s * 2.0), max(y, y + s * 2.0), -4.5, -2.5, "Under"))
    objs.append(join(hoods, "Ends"))
    if kind == "lead":
        # same lights as the previous train: 2.5 mm wide, 4 mm in from each side,
        # headlight 2.8..4.8 mm and taillight 5.4..6.6 mm above the floor
        for x0, x1 in ((WALL_OUT_L + 4.0, WALL_OUT_L + 6.5), (2 * CX - WALL_OUT_L - 6.5, 2 * CX - WALL_OUT_L - 4.0)):
            objs.append(box("Headlight", x0, x1, -1.06, -0.98, 2.8, 4.8, "Headlight"))
            objs.append(box("Taillight", x0, x1, -1.06, -0.98, 5.4, 6.6, "Taillight"))

    # 6. orient for three.js and export ----------------------------------------
    body = join([shell, parts["RoofUnit"]], "Body")
    statics = [body, parts["Underfloor"]] + ([parts["Skirt"]] if kind == "lead" else []) + objs
    root = bpy.data.objects.new("TrainCar_" + kind.capitalize(), None)
    bpy.context.scene.collection.objects.link(root)
    # center on the walls and the car's middle, rail top at 0, front (low y) to +X, metres
    xf = Matrix.Scale(SCALE, 4) @ Matrix.Rotation(math.pi / 2, 4, "Z") @ Matrix.Translation((-CX, -MID, -RAIL_Z))
    for o in statics + doors:
        o.data.transform(xf @ o.matrix_world)
        o.matrix_world = Matrix.Identity(4)
        if o.name.startswith("Door_"):
            # origin at the leaf's own center, so it moves from its closed spot
            c = sum((v.co for v in o.data.vertices), Vector()) / len(o.data.vertices)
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
    offsets = [round((MID - (a + b) / 2) * SCALE, 3) for a, b in doors_y]
    print("EXPORTED", path, "tris", tris, "doors", len(doors), "door offsets (m)", offsets)


for k in ("lead", "middle"):
    build(k)
