"""Daybreak carrier and Halberd destroyer, metres. Long axis +Y."""
from model import bounds, box, loft, socket, strut, tube


def drives(root, lod, span, stern, radius):
    detail = (24, 16, 8)[lod]
    for sign in (-1, 1):
        for i in (0, 1):
            x = sign * (span + i * radius * 2.2)
            tube("Magnetic bell", (x, stern + 8, 0), (x, stern, 0),
                 radius, radius * .72, "Steel", root, detail, .88)
            tube("Ionic ring", (x, stern + 1, 0), (x, stern - .15, 0),
                 radius * .77, radius * .28, "Ion", root, detail)
            if lod < 2:
                for j in range(3):
                    tube("Cooling hoop", (x, stern+2+j*1.6, 0), (x, stern+2.6+j*1.6, 0),
                         radius, radius*.9, "Aluminum", root, detail)


def island(root, lod, x, y, z, width, paint):
    loft("Armored conning tower", [(y-10,x,z-3,z+12,width*.8),
         (y,x,z-3,z+10,width), (y+12,x,z-3,z+4,width*.5)], paint, root, .45)
    box("Observation gallery", (x,y, z+11), (width*2.35,15,2), "Ion",root,.4)
    box("Bridge visor", (x,y-1,z+13), (width*2.52,17,2), "Composite",root,.5)
    box("Relay mast", (x,y-4,z+18), (1.3,1.3,11), "Steel", root)
    if lod < 2:
        for i in range(-4,5):
            box("Bridge frame", (x+i*width*.26,y+7.5,z+11),(.4,1,2.4),"Steel",root)
        box("Scan array",(x,y-4,z+20),(11,2,2),"Aluminum",root,.2)


def battery(root, lod, x, height, paint, beacon):
    # Twin collimators straddle the shared firing socket at longitudinal +18.
    detail = (16, 10, 6)[lod]
    tube("Bearing", (x, 1, height-8), (x, 1, height-1), 6.5, 2.5,
         "Steel", root, detail, .87)
    loft("Mantlet", [(-5,x,height-2,height+1,4), (0,x,height-3,height+3,6),
                     (6,x,height-2,height+2,4.5)], paint, root, .45)
    for dx in (-2, 2):
        u = x + dx
        box("Mass driver", (u, 11, height), (2.1, 14, 2.5), "Composite", root, .18)
        if lod < 2:
            box("Breech", (u, 8, height), (2.8, 6, 3.2), "Aluminum", root, .16)
            box("Inductor", (u, 14, height+1.25), (.6, 6, .3), beacon, root)
    if lod == 0:
        for i in range(-2, 3):
            box("Recoil vent", (x+i*1.5, 0, height+3), (1, 3, .32), "Composite", root)


def signal_stations(carrier):
    # The outboard stations clear the launch shields or the lance skirts.
    yield "dorsal", (0, -44, 39.5) if carrier else (0, -35, 37.5), (0, 0, 1)
    yield "ventral", (0, -47, -19) if carrier else (0, -31, -13), (0, 0, -1)
    yield "tail", (0, -93, 8) if carrier else (0, -65, 6), (0, -1, 0)
    for sign, side in [(-1, "port"), (1, "starboard")]:
        x, y = (68, -34) if carrier else (46, -21)
        yield side, (sign*x, y, 2), (sign, 0, 0)
        yield "pulse-" + side, (sign*x, y-4, 2), (sign, 0, 0)


def lanterns(root, lod, carrier):
    for name, at, axis in signal_stations(carrier):
        back = tuple(a-3*d for a,d in zip(at, axis))
        strut("Signal pedestal", back, at, 1.65, "Steel", root)
        if lod < 2:
            rim = tuple(a-.45*d for a,d in zip(at, axis))
            tube("Lantern guard", back, rim, 1.58, .92, "Aluminum", root, 12, .76)


def carrier(root, lod):
    lanterns(root, lod, True)
    loft("Keel", [(-92,0,-13,15,32),(-47,0,-18,17,41),(53,0,-15,14,34),
        (104,0,-7,7,18)], "Composite",root,.7)
    drives(root,lod,8,-99,7)
    island(root,lod,0,-40,15,10,"Porcelain")
    for s in (-1,1):
        battery(root,lod,s*11,21,"MarinePaint","Ion")
        x=s*40
        for i in range(3):
            y=40+20*i
            z=14.9-i*2.35
            box("Bow fascia",(s*9,y,z),(14-i*2,18,4),"Porcelain",root,.65)
            box("Guidance strip",(s*3.6,y,z+2),(2.2,17,.4),"MarinePaint",root)
        for y in (-32,28):
            box("Barrier",(s*44,y,13),(30,5,1.3),"MarinePaint",root,.2)
            if lod==0:
                for j in range(4):
                    box("Landing chequer",(s*(36+j*5),y,13.8),(2,5,.3),"Porcelain",root)
        if lod<2:
            for i in range(3):
                y=-18-i*12
                box("Cable trunk",(s*15,y,17),(8,11,3.8),"Steel",root,.4)
                box("Service panel",(s*15,y,19),(5,8,.35),"MarinePaint",root)
        loft("Launch deck", [(-87,x,-10,-6,16),(-20,x,-11,-7,23),
             (66,x,-10,-6,20),(90,x,-8,-5,13)],"Steel",root,.6)
        loft("Outer shield", [(-88,s*54,-7,12,5),(-35,s*58,-12,14,9),
             (48,s*57,-11,11,6),(72,s*54,-7,7,3)],"Porcelain",root,.5)
        for i in range(5):
            y=-70+i*30
            box("Bay canopy",(x,y,10),(34,28,5),"Porcelain",root,.65 if lod<2 else 0)
            box("Rescue stripe",(x+s*8,y,12.7),(4,28,.5),"MarinePaint",root)
            box("Berth beacon",(s*58,y,0),(6,23,1.5),"Ion",root)
            if lod<2:
                box("Launch rail",(x+s*4,y,-5.7),(1,29,1),"Ion",root)
                box("Lift well",(x-s*4,y,12.65),(10,22,.55),"Composite",root,.15)
                for j in range(5 if lod==0 else 2):
                    box("Intake",(x-s*4,y-8+j*4,13),(9,2,1),"Steel",root)
                strut("Truss",(s*61,y-12,-6),(s*63,y+11,8),1.6,"MarinePaint",root)
        if lod < 2:
            for i in range(5):
                y = -58+i*30
                x_rail = s * (66 - abs(y+35)*.082)
                strut("Shield stringer", (x_rail, y-10, 4), (x_rail, y+10, 4), 1.7, "Steel", root)
                for k in (-1, 1):
                    strut("Shield rib", (x_rail, y+k*8, 4), (x_rail-s*6, y+k*8, 11),
                          1.35, "MarinePaint", root)
        box("Recovery pad", (x,-77,14), (26,36,2), "Composite",root,.45)
        for k in (-1,1):
            box("Deck edge", (x+k*12,-77,15.2), (1,35,.6), "Ion",root)
            box("Touchdown", (x+k*5,-77,15.2), (1.3,15,.6), "Porcelain",root)
        box("Pad crossbar", (x,-77,15.2), (10,1.3,.6), "Porcelain",root)
        box("Approach marker",(x,64,7),(27,1.5,1.3),"Ion",root)
        for i in range(4):
            box("Keel armor",(s*11, -7+i*24,13-i*1.8),(19,22,6),"Porcelain",root,.7)
            if lod==0:
                for j in range(6):
                    box("Hull light",(s*61,-70+i*33+j*4,6),(3,2,.8),"Ion",root)
    return [bounds((70,180,30))]+[bounds((31,154,22),(s*47,-9,0)) for s in (-1,1)]


def destroyer(root,lod):
    lanterns(root, lod, False)
    loft("Lance spine",[(-64,0,-10,11,24),(-31,0,-12,16,27),
         (14,0,-9,10,20),(48,0,-4,4,8)],"Steel",root,.85)
    drives(root,lod,5,-70,5)
    island(root,lod,0,-31,13,7,"SafetyAmber")
    for s in (-1,1):
        battery(root,lod,s*19,16,"SafetyAmber","Indicator")
        for i in range(3):
            x=s*(25-i*4)
            y=-20+20*i
            box("Spaced armor",(x,y,13.7-1.6*i),(11,18,3),"SafetyAmber",root,.48)
            box("Inset",(x,y,15.2-1.6*i),(7,13,.4),"Composite",root)
            if lod<2:
                for k in range(3):
                    box("Capacitor",(x,y-4+k*4,15.5-1.6*i),(5,1.65,.3),"Indicator",root)
        for i in range(4):
            box("Reactor cladding",(s*5,-17+i*14,16-i*2),(9,13,3),"Steel",root,.44)
            box("Heat duct",(s*2,-17+i*14,17.6-i*2),(1,11,.4),"Indicator",root)
        loft("Forward lance",[(-48,s*26,-7,6,12),(-22,s*30,-10,10,15),
            (23,s*17,-9,9,13),(70,s*8,-3,4,5)],"Composite",root,.45)
        loft("Dorsal carapace",[(-46,s*25,4,10,10),(-13,s*24,5,14,14),
            (36,s*13,3,9,8),(60,s*9,2,5,4)],"SafetyAmber",root,.4)
        box("Siege cannon",(s*8,59,0),(4,31,4),"Steel",root,.5)
        box("Firing edge",(s*8,74,0),(3,1.5,3),"SafetyAmber",root)
        for i in range(6):
            box("Ablative skirt",(s*(39-i*2.6),-27+i*10,1),(8,7.8,14-i),
                "Aluminum",root,.5 if lod<2 else 0)
            if lod<2:
                box("Armor seam",(s*(38-i*2.6),-27+i*10,8-i*.44),(4,6,1.4),"Composite",root)
                for j in range(4 if lod==0 else 1):
                    box("Heat sink",(s*17,-56+i*6,11+j*.7),(9,2.7,.4),"Composite",root)
        strut("Thermal vane",(s*16,-50,0),(s*40,-63,24),4,"SafetyAmber",root)
        if lod < 2:
            strut("Vane leading edge", (s*17,-47.8,1), (s*40,-60.8,24), 1.9, "Steel", root)
            for i in range(6):
                x = 20 + i*3.4
                y = -50 - (x-16)*13/24
                strut("Radiator fin", (s*x,y,x-16), (s*(x-3),y-6,x-13),
                      1.65, "Aluminum", root)
        if lod == 0:
            for y in (54, 60, 66):
                tube("Accelerator hoop", (s*8,y,0), (s*8,y+1.6,0),
                     3.25, 1.85, "SafetyAmber", root, 8)
    return [bounds((47,103,23),(0,-10,0))]+[bounds((12,55,9),(s*12,43,0)) for s in (-1,1)]


def module_rig(asset, root, mechanism):
    large = asset == "meridian-daybreak"
    for label, pos, _ in signal_stations(large):
        socket(root, "light", label, pos)
    for s, side in [(-1,"port"),(1,"starboard")]:
        socket(root,"engine",side,(s*(8 if large else 5),-99 if large else -70,0))
        socket(root,"turret",side,(s*(11 if large else 19),18,21 if large else 16))
        if large:
            socket(root,"dock","recovery-"+side,(s*40,-77,21))
            socket(root,"hangar",side,(s*42,63,0))
    socket(root,"dock","service",(0,-45,29 if large else 27))
