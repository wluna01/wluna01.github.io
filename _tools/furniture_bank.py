"""Rebuild the two map assets with pandas and shapely >= 2.1.

From the repo root, run python _tools/furniture_bank.py /path/to/furniture-bank.zip
Use the original archive from https://www.kaggle.com/datasets/wluna01/furniture-bank
Keep the input outside the web root. Only area aggregates leave this script.
An optional second argument supplies the Statistics Canada GeoJSON offline.
"""
import json
import sys
from pathlib import Path
from urllib.request import urlopen
from zipfile import ZipFile

import pandas as pd
import shapely as geo
from shapely.affinity import affine_transform

BOUNDARIES = (
    "https://services.arcgis.com/wjcPoefzjpzCgffS/arcgis/rest/services/"
    "FSA2016/FeatureServer/0/query?where=CFSAUID+LIKE+%27M%25%27"
    "&outFields=CFSAUID&outSR=4326&f=geojson"
)
TYPES = ["In Kind Donation", "Delivery"]
VALUE = "In Kind Value (Tax Receipt Value)"


def summarize(archive):
    with ZipFile(archive) as files:
        data = pd.read_csv(files.open("MAPPING DATA.csv"), encoding="latin-1",
                           usecols=["Mailing City", "POSTALCODE", "Type", VALUE])
        codes = pd.read_csv(files.open("ONTARIO COORDINATE FILE.csv"),
                            encoding="latin-1", usecols=["PostalCode", "FSA"])
    data = data[data["Mailing City"] == "Toronto"].copy()
    data["PostalCode"] = data.POSTALCODE.str.strip().str.upper().str.replace(" ", "")
    codes["PostalCode"] = codes.PostalCode.str.strip().str.upper()
    data[VALUE] = data[VALUE].replace(r"[$,]", "", regex=True).astype(float)

    # Preserve the original inner join, including repeated matches.
    rows = data.merge(codes, on="PostalCode")
    counts = rows.groupby(["FSA", "Type"]).size().unstack(fill_value=0)[TYPES]
    counts = counts[counts.sum(axis=1) >= 100]
    counts.columns = ["donation_rows", "delivery_rows"]

    # The notebook applies the quantile filter AFTER the join on full codes.
    totals = data.groupby(["PostalCode", "Type"], as_index=False)[VALUE].sum()
    matched = totals.merge(codes, on="PostalCode")
    cutoff = matched[VALUE].quantile(.99)
    kept = matched[matched[VALUE] < cutoff]
    values = kept.groupby(["FSA", "Type"])[VALUE].sum().unstack(fill_value=0)[TYPES]
    values.columns = ["donated_cad", "delivered_cad"]
    result = counts.join(values).fillna(0)
    print(len(data), "Toronto rows,", len(rows), "matches,", len(matched),
          "value groups before cutoff", cutoff, "and", len(kept), "after")
    print(result.sum())
    return result


def outline(shape):
    # Fit a local equirectangular projection into an 1090 by 820 SVG.
    shape = affine_transform(shape, [2000, 0, 0, -2765, 159300, 121291])
    shape = shape.simplify(1.15)
    polygons = sorted(geo.get_parts(shape), key=lambda p: -p.area)
    x, y = geo.maximum_inscribed_circle(polygons[0], tolerance=.5).coords[0]
    paths = []
    for part in polygons:
        for ring in geo.get_rings(part):
            points = [f"{round(a)},{round(b)}" for a, b in ring.coords[:-1]]
            paths.append("M" + " ".join(points) + "Z")
    return {"x": round(x), "y": round(y), "path": "".join(paths)}


if __name__ == "__main__":
    stats = summarize(sys.argv[1])
    with (open(sys.argv[2]) if len(sys.argv) > 2 else urlopen(BOUNDARIES, timeout=60)) as src:
        features = json.load(src)["features"]
    areas = {}
    for item in features:
        code = item["properties"]["CFSAUID"]
        area = outline(geo.geometry.shape(item["geometry"]))
        if code in stats.index:
            area.update(stats.loc[code].to_dict())
        areas[code] = area
    assert set(stats.index) <= areas.keys()
    output = Path("furniture-bank")
    stats.to_csv(output / "areas.csv", float_format="%.2f")
    (output / "areas.json").write_text(json.dumps(areas, sort_keys=True, separators=(",", ":")) + "\n")
