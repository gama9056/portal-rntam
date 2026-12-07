"""Convierte un shapefile de polígonos en UTM 19S (WGS84) a GeoJSON WGS84, sin dependencias.
Uso: python shp2geojson.py entrada.shp salida.geojson [tolerancia_m]
"""
import json
import math
import struct
import sys


def leer_dbf(ruta, codificacion):
    with open(ruta, "rb") as f:
        datos = f.read()
    n_reg, long_cab, long_reg = struct.unpack("<IHH", datos[4:12])
    campos = []
    pos = 32
    while datos[pos] != 0x0D:
        nombre = datos[pos:pos + 11].split(b"\x00")[0].decode("ascii")
        tipo = chr(datos[pos + 11])
        largo = datos[pos + 16]
        campos.append((nombre, tipo, largo))
        pos += 32
    registros = []
    for i in range(n_reg):
        ini = long_cab + i * long_reg
        reg = datos[ini:ini + long_reg]
        if reg[:1] == b"*":
            continue
        off = 1
        fila = {}
        for nombre, tipo, largo in campos:
            crudo = reg[off:off + largo].decode(codificacion, errors="replace").strip()
            off += largo
            if tipo in "NF":
                try:
                    num = float(crudo)
                    fila[nombre] = int(num) if num.is_integer() and "." not in crudo else num
                except ValueError:
                    fila[nombre] = None
            else:
                fila[nombre] = crudo
        registros.append(fila)
    return registros


def leer_shp(ruta):
    with open(ruta, "rb") as f:
        datos = f.read()
    tipo_arch = struct.unpack("<i", datos[32:36])[0]
    if tipo_arch not in (5, 15, 25):
        raise SystemExit(f"Tipo de geometría no soportado: {tipo_arch}")
    pos = 100
    formas = []
    while pos < len(datos):
        _, largo = struct.unpack(">ii", datos[pos:pos + 8])
        cont = datos[pos + 8:pos + 8 + largo * 2]
        pos += 8 + largo * 2
        tipo = struct.unpack("<i", cont[:4])[0]
        if tipo == 0:
            formas.append([])
            continue
        n_partes, n_puntos = struct.unpack("<ii", cont[36:44])
        partes = list(struct.unpack(f"<{n_partes}i", cont[44:44 + 4 * n_partes]))
        base = 44 + 4 * n_partes
        pts = [struct.unpack("<dd", cont[base + 16 * k: base + 16 * k + 16]) for k in range(n_puntos)]
        partes.append(n_puntos)
        formas.append([pts[partes[k]:partes[k + 1]] for k in range(n_partes)])
    return formas


# --- UTM inversa (Snyder), WGS84 ---
A = 6378137.0
F = 1 / 298.257223563
E2 = F * (2 - F)
EP2 = E2 / (1 - E2)
K0 = 0.9996
LON0 = math.radians(-69.0)
FE, FN = 500000.0, 10000000.0
E1 = (1 - math.sqrt(1 - E2)) / (1 + math.sqrt(1 - E2))


def utm_a_geo(x, y):
    m = (y - FN) / K0
    mu = m / (A * (1 - E2 / 4 - 3 * E2 ** 2 / 64 - 5 * E2 ** 3 / 256))
    p1 = (mu + (3 * E1 / 2 - 27 * E1 ** 3 / 32) * math.sin(2 * mu)
          + (21 * E1 ** 2 / 16 - 55 * E1 ** 4 / 32) * math.sin(4 * mu)
          + (151 * E1 ** 3 / 96) * math.sin(6 * mu)
          + (1097 * E1 ** 4 / 512) * math.sin(8 * mu))
    c1 = EP2 * math.cos(p1) ** 2
    t1 = math.tan(p1) ** 2
    n1 = A / math.sqrt(1 - E2 * math.sin(p1) ** 2)
    r1 = A * (1 - E2) / (1 - E2 * math.sin(p1) ** 2) ** 1.5
    d = (x - FE) / (n1 * K0)
    lat = p1 - (n1 * math.tan(p1) / r1) * (
        d ** 2 / 2 - (5 + 3 * t1 + 10 * c1 - 4 * c1 ** 2 - 9 * EP2) * d ** 4 / 24
        + (61 + 90 * t1 + 298 * c1 + 45 * t1 ** 2 - 252 * EP2 - 3 * c1 ** 2) * d ** 6 / 720)
    lon = LON0 + (d - (1 + 2 * t1 + c1) * d ** 3 / 6
                  + (5 - 2 * c1 + 28 * t1 - 3 * c1 ** 2 + 8 * EP2 + 24 * t1 ** 2) * d ** 5 / 120) / math.cos(p1)
    return math.degrees(lon), math.degrees(lat)


def simplificar(puntos, tol):
    if tol <= 0 or len(puntos) < 5:
        return puntos
    mantener = [False] * len(puntos)
    mantener[0] = mantener[-1] = True
    pila = [(0, len(puntos) - 1)]
    while pila:
        i, j = pila.pop()
        (x1, y1), (x2, y2) = puntos[i], puntos[j]
        dx, dy = x2 - x1, y2 - y1
        largo = math.hypot(dx, dy)
        dmax, kmax = 0.0, -1
        for k in range(i + 1, j):
            px, py = puntos[k]
            dist = abs(dy * px - dx * py + x2 * y1 - y2 * x1) / largo if largo else math.hypot(px - x1, py - y1)
            if dist > dmax:
                dmax, kmax = dist, k
        if dmax > tol and kmax > 0:
            mantener[kmax] = True
            pila += [(i, kmax), (kmax, j)]
    res = [p for p, m in zip(puntos, mantener) if m]
    return res if len(res) >= 4 else puntos


def area_firmada(anillo):
    return sum(x1 * y2 - x2 * y1 for (x1, y1), (x2, y2) in zip(anillo, anillo[1:])) / 2


def main():
    entrada, salida = sys.argv[1], sys.argv[2]
    tol = float(sys.argv[3]) if len(sys.argv) > 3 else 0
    base = entrada[:-4]
    try:
        with open(base + ".cpg", encoding="ascii") as f:
            cod = f.read().strip() or "latin-1"
    except OSError:
        cod = "latin-1"
    if cod.upper() in ("UTF-8", "UTF8"):
        cod = "utf-8"
    atributos = leer_dbf(base + ".dbf", cod)
    formas = leer_shp(entrada)

    features = []
    total_in = total_out = 0
    for idx, partes in enumerate(formas):
        if not partes:
            continue
        poligonos = []  # en shapefile: anillos exteriores horarios (área negativa), huecos antihorarios
        for anillo in partes:
            total_in += len(anillo)
            simp = simplificar(anillo, tol)
            total_out += len(simp)
            geo = [[round(c, 6) for c in utm_a_geo(x, y)] for x, y in simp]
            if area_firmada(anillo) <= 0:
                poligonos.append([geo[::-1]])  # GeoJSON (RFC 7946): exterior antihorario
            elif poligonos:
                poligonos[-1].append(geo[::-1])
            else:
                poligonos.append([geo])
        geom = ({"type": "Polygon", "coordinates": poligonos[0]} if len(poligonos) == 1
                else {"type": "MultiPolygon", "coordinates": poligonos})
        features.append({"type": "Feature", "properties": atributos[idx] if idx < len(atributos) else {}, "geometry": geom})

    with open(salida, "w", encoding="utf-8") as f:
        json.dump({"type": "FeatureCollection", "features": features}, f, ensure_ascii=False, separators=(",", ":"))
    print(f"{salida}: {len(features)} entidades, {total_in} -> {total_out} vértices")


if __name__ == "__main__":
    main()
