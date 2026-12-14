"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import * as maplibregl from "maplibre-gl";
type MLMap = maplibregl.Map;
import {
  Search, Layers, MapPin, X, Navigation, Compass, Mountain, Building2, Satellite,
  Ruler, Bookmark, BookmarkPlus, Trash2, Camera, Share2, LocateFixed, Route,
  Info, ChevronLeft, Sun, Moon, Gauge, Eye, EyeOff, Plus, Minus, RotateCcw,
  Globe, AlertTriangle, CheckCircle2, Loader2, Home, Flag, Trees, Droplets,
  Landmark, School, Hospital, Train, Zap, Menu, Settings2,
} from "lucide-react";
import { DISTRICTS, LANDMARKS, IBB_CENTER, IBB_BOUNDS, type District } from "@/lib/districts";
import { pathLength, polygonAreaSqMeters, formatDistance, formatArea, buildingHeight, clampBbox } from "@/lib/geo";

type LayerState = { buildings: boolean; satellite: boolean; terrain: boolean; roads: boolean; boundaries: boolean; labels: boolean; facilities: boolean; natural: boolean };
type SearchResult = { name: string; nameEn: string; lat: number; lng: number; zoom: number; type: string; source: string };
type BookmarkRow = { id: number; name: string; nameEn: string | null; lat: number; lng: number; zoom: number | null; pitch: number | null; bearing: number | null; category: string | null; notes: string | null; createdAt: string };
type FeatureInfo = { title: string; subtitle: string; coords: [number, number]; type: string; height?: number; heightVerified?: boolean; source: string; tags: Record<string, string>; elevation?: number | null };

const LIBERTY_STYLE = "https://openfreemap.org/styles/liberty";
const SATELLITE_TILES = "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}";
const TERRARIUM_TILES = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png";

export default function MapApp() {
  const mapRef = useRef<MLMap | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [mapReady, setMapReady] = useState(false);
  const [layers, setLayers] = useState<LayerState>({ buildings: true, satellite: false, terrain: true, roads: true, boundaries: true, labels: true, facilities: true, natural: true });
  const [dark, setDark] = useState(true);
  const [lowPerf, setLowPerf] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [showLayers, setShowLayers] = useState(false);
  const [showDistricts, setShowDistricts] = useState(false);
  const [showBookmarks, setShowBookmarks] = useState(false);
  const [showAbout, setShowAbout] = useState(false);
  const [bookmarks, setBookmarks] = useState<BookmarkRow[]>([]);
  const [info, setInfo] = useState<FeatureInfo | null>(null);
  const [coords, setCoords] = useState<[number, number] | null>(null);
  const [elevation, setElevation] = useState<number | null>(null);
  const [measureMode, setMeasureMode] = useState<"none" | "distance" | "area">("none");
  const [measurePts, setMeasurePts] = useState<[number, number][]>([]);
  const [measureStats, setMeasureStats] = useState<string>("");
  const [buildingCount, setBuildingCount] = useState(0);
  const [loadingBuildings, setLoadingBuildings] = useState(false);
  const [routeInfo, setRouteInfo] = useState<string>("");
  const [routeFrom, setRouteFrom] = useState<[number, number] | null>(null);
  const [toast, setToast] = useState("");
  const [bookmarkName, setBookmarkName] = useState("");
  const [showBookmarkForm, setShowBookmarkForm] = useState(false);
  const [mobileMenu, setMobileMenu] = useState(false);
  const fetchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const elevTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = (msg: string) => { setToast(msg); setTimeout(() => setToast(""), 3200); };

  const loadBookmarks = useCallback(async () => {
    try { const r = await fetch("/api/bookmarks"); const d = await r.json(); setBookmarks(d.bookmarks || []); } catch { /* ignore */ }
  }, []);

  const flyTo = useCallback((lat: number, lng: number, zoom: number, pitch = 0, bearing = 0) => {
    mapRef.current?.flyTo({ center: [lng, lat], zoom, pitch, bearing, duration: 2200, essential: true });
  }, []);

  const fetchOsmData = useCallback(async () => {
    const map = mapRef.current;
    if (!map || !map.isStyleLoaded()) return;
    const bounds = map.getBounds();
    const bbox = clampBbox([bounds.getWest(), bounds.getSouth(), bounds.getEast(), bounds.getNorth()], map.getZoom() < 11 ? 0.9 : 0.45);
    setLoadingBuildings(true);
    try {
      const [bRes, rRes, pRes, wRes] = await Promise.all([
        fetch(`/api/overpass?kind=buildings&bbox=${bbox.join(",")}`),
        fetch(`/api/overpass?kind=roads&bbox=${bbox.join(",")}`),
        fetch(`/api/overpass?kind=places&bbox=${bbox.join(",")}`),
        fetch(`/api/overpass?kind=water&bbox=${bbox.join(",")}`),
      ]);
      const [b, r, p, w] = await Promise.all([bRes.json(), rRes.json(), pRes.json(), wRes.json()]);
      const enrich = (fc: GeoJSON.FeatureCollection) => ({
        ...fc, features: fc.features.map((f) => {
          const h = buildingHeight(f.properties as Record<string, string>);
          return { ...f, properties: { ...(f.properties as object), _height: h.height, _heightVerified: h.verified } };
        }),
      });
      if (map.getSource("osm-buildings")) (map.getSource("osm-buildings") as maplibregl.GeoJSONSource).setData(enrich(b.featureCollection));
      if (map.getSource("osm-roads")) (map.getSource("osm-roads") as maplibregl.GeoJSONSource).setData(r.featureCollection);
      if (map.getSource("osm-places")) (map.getSource("osm-places") as maplibregl.GeoJSONSource).setData(p.featureCollection);
      if (map.getSource("osm-water")) (map.getSource("osm-water") as maplibregl.GeoJSONSource).setData(w.featureCollection);
      setBuildingCount(b.featureCollection?.features?.length || 0);
    } catch { /* graceful */ }
    setLoadingBuildings(false);
  }, []);

  const updateMeasure = (pts: [number, number][]) => {
    const map = mapRef.current; if (!map) return;
    const src = map.getSource("measure") as maplibregl.GeoJSONSource | undefined;
    if (!src) return;
    if (measureMode === "distance") {
      const line: GeoJSON.Feature = { type: "Feature", geometry: { type: "LineString", coordinates: pts }, properties: {} };
      const pointFeats = pts.map((c) => ({ type: "Feature", geometry: { type: "Point", coordinates: c }, properties: {} } as GeoJSON.Feature));
      src.setData({ type: "FeatureCollection", features: [line, ...pointFeats] });
      setMeasureStats(`المسافة: ${formatDistance(pathLength(pts))} (${pts.length} نقاط)`);
    } else if (measureMode === "area") {
      if (pts.length >= 3) {
        const poly: GeoJSON.Feature = { type: "Feature", geometry: { type: "Polygon", coordinates: [[...pts, pts[0]]] }, properties: {} };
        const pointFeats = pts.map((c) => ({ type: "Feature", geometry: { type: "Point", coordinates: c }, properties: {} } as GeoJSON.Feature));
        src.setData({ type: "FeatureCollection", features: [poly, ...pointFeats] });
        setMeasureStats(`المساحة: ${formatArea(polygonAreaSqMeters(pts))} (${pts.length} نقاط)`);
      } else {
        const pointFeats = pts.map((c) => ({ type: "Feature", geometry: { type: "Point", coordinates: c }, properties: {} } as GeoJSON.Feature));
        src.setData({ type: "FeatureCollection", features: pointFeats });
        setMeasureStats(`أضف ${3 - pts.length} نقاط أخرى لإغلاق المضلع`);
      }
    }
  };

  // ---- Map init ----
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = new maplibregl.Map({
      container: containerRef.current,
      style: LIBERTY_STYLE,
      center: [IBB_CENTER.lng, IBB_CENTER.lat],
      zoom: IBB_CENTER.zoom,
      pitch: 55,
      bearing: -20,
      maxPitch: 85,
      attributionControl: { compact: true },
      // @ts-expect-error preserveDrawingBuffer enables screenshot export
      preserveDrawingBuffer: true,
    });
    mapRef.current = map;
    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), "bottom-left");
    map.addControl(new maplibregl.ScaleControl({ maxWidth: 120, unit: "metric" }), "bottom-right");
    map.addControl(new maplibregl.GeolocateControl({ trackUserLocation: true, showUserLocation: true }), "bottom-left");

    map.on("load", () => {
      // Satellite source
      map.addSource("satellite", { type: "raster", tiles: [SATELLITE_TILES], tileSize: 256, attribution: "Esri, Maxar, Earthstar Geographics" });
      map.addLayer({ id: "satellite-layer", type: "raster", source: "satellite", paint: { "raster-opacity": 1 }, layout: { visibility: "none" } }, "waterway-tunnel");

      // Terrain source (Terrarium DEM)
      map.addSource("terrarium", { type: "raster-dem", tiles: [TERRARIUM_TILES], tileSize: 256, encoding: "terrarium", maxzoom: 15 });
      map.setTerrain({ source: "terrarium", exaggeration: 1.25 });
      map.addLayer({ id: "hillshade", type: "hillshade", source: "terrarium", paint: { "hillshade-exaggeration": 0.35, "hillshade-shadow-color": "#1e293b" } });

      // Ibb boundary polygon (approximate governorate extent box + label)
      const boundaryGeo: GeoJSON.Feature = {
        type: "Feature",
        geometry: { type: "Polygon", coordinates: [[
          [IBB_BOUNDS[0], IBB_BOUNDS[1]], [IBB_BOUNDS[2], IBB_BOUNDS[1]], [IBB_BOUNDS[2], IBB_BOUNDS[3]], [IBB_BOUNDS[0], IBB_BOUNDS[3]], [IBB_BOUNDS[0], IBB_BOUNDS[1]],
        ]] },
        properties: { name: "محافظة إب — Ibb Governorate (extent)" },
      };
      map.addSource("ibb-boundary", { type: "geojson", data: boundaryGeo });
      map.addLayer({ id: "ibb-boundary-fill", type: "fill", source: "ibb-boundary", paint: { "fill-color": "#0ea5e9", "fill-opacity": 0.04 } });
      map.addLayer({ id: "ibb-boundary-line", type: "line", source: "ibb-boundary", paint: { "line-color": "#38bdf8", "line-width": 2, "line-dasharray": [2, 2] } });

      // District markers source
      const districtGeo: GeoJSON.FeatureCollection = {
        type: "FeatureCollection",
        features: [...DISTRICTS, ...LANDMARKS].map((d) => ({
          type: "Feature", geometry: { type: "Point", coordinates: [d.lng, d.lat] },
          properties: { id: d.id, nameAr: d.nameAr, nameEn: d.nameEn, type: d.type },
        })),
      };
      map.addSource("districts", { type: "geojson", data: districtGeo });
      map.addLayer({ id: "district-dots", type: "circle", source: "districts", paint: { "circle-radius": 5, "circle-color": "#f59e0b", "circle-stroke-color": "#fff", "circle-stroke-width": 1.5 }, minzoom: 8, maxzoom: 13 });
      map.addLayer({ id: "district-labels", type: "symbol", source: "districts", layout: { "text-field": ["get", "nameAr"], "text-size": 11, "text-optional": true }, paint: { "text-color": "#fde68a", "text-halo-color": "rgba(0,0,0,.7)", "text-halo-width": 1.5 }, minzoom: 8, maxzoom: 13 });

      // OSM data sources (populated via Overpass)
      map.addSource("osm-buildings", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
      map.addSource("osm-roads", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
      map.addSource("osm-places", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
      map.addSource("osm-water", { type: "geojson", data: { type: "FeatureCollection", features: [] } });

      map.addLayer({ id: "osm-water-layer", type: "line", source: "osm-water", paint: { "line-color": "#38bdf8", "line-width": 2 }, layout: { visibility: "visible" } });
      map.addLayer({ id: "osm-roads-casing", type: "line", source: "osm-roads", paint: { "line-color": "#475569", "line-width": 3 }, layout: { visibility: "visible" } });
      map.addLayer({ id: "osm-roads-layer", type: "line", source: "osm-roads", paint: { "line-color": "#e2e8f0", "line-width": 1.6 }, layout: { visibility: "visible" } });
      map.addLayer({ id: "buildings-3d", type: "fill-extrusion", source: "osm-buildings", paint: {
        "fill-extrusion-color": ["match", ["get", "building"], "mosque", "#f59e0b", "school", "#34d399", "hospital", "#f87171", "#cbd5e1"],
        "fill-extrusion-height": ["get", "_height"],
        "fill-extrusion-base": 0,
        "fill-extrusion-opacity": 0.92,
      } });
      map.addLayer({ id: "buildings-2d", type: "fill", source: "osm-buildings", paint: { "fill-color": "#94a3b8", "fill-opacity": 0.5 }, minzoom: 0, maxzoom: 15.5 });
      map.addLayer({ id: "places-layer", type: "circle", source: "osm-places", paint: { "circle-radius": 4, "circle-color": "#a78bfa", "circle-stroke-color": "#fff", "circle-stroke-width": 1 } });

      // Measure + route + marker sources
      map.addSource("measure", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
      map.addLayer({ id: "measure-line", type: "line", source: "measure", paint: { "line-color": "#f43f5e", "line-width": 3 }, filter: ["==", "$type", "LineString"] });
      map.addLayer({ id: "measure-fill", type: "fill", source: "measure", paint: { "fill-color": "#f43f5e", "fill-opacity": 0.25 }, filter: ["==", "$type", "Polygon"] });
      map.addLayer({ id: "measure-pts", type: "circle", source: "measure", paint: { "circle-radius": 5, "circle-color": "#f43f5e", "circle-stroke-color": "#fff", "circle-stroke-width": 2 }, filter: ["==", "$type", "Point"] });
      map.addSource("route-src", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
      map.addLayer({ id: "route-line", type: "line", source: "route-src", paint: { "line-color": "#22c55e", "line-width": 4 } });
      map.addSource("user-marker", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
      map.addLayer({ id: "user-marker-layer", type: "circle", source: "user-marker", paint: { "circle-radius": 8, "circle-color": "#3b82f6", "circle-stroke-color": "#fff", "circle-stroke-width": 2.5 } });

      setMapReady(true);
      fetchOsmData();
    });

    map.on("mousemove", (e) => {
      setCoords([e.lngLat.lat, e.lngLat.lng]);
      if (elevTimer.current) clearTimeout(elevTimer.current);
      elevTimer.current = setTimeout(async () => {
        try { const r = await fetch(`/api/elevation?lat=${e.lngLat.lat}&lng=${e.lngLat.lng}`); const d = await r.json(); setElevation(d.elevation ?? null); } catch { setElevation(null); }
      }, 500);
    });

    map.on("click", async (e) => {
      const lngLat: [number, number] = [e.lngLat.lng, e.lngLat.lat];
      if (measureMode !== "none") {
        const pts = [...measurePts, lngLat];
        setMeasurePts(pts);
        updateMeasure(pts);
        return;
      }
      // Building click
      const b = map.queryRenderedFeatures(e.point, { layers: ["buildings-3d", "buildings-2d"] });
      if (b.length) {
        const p = b[0].properties as Record<string, string>;
        const h = buildingHeight(p);
        setInfo({
          title: p.name || p["name:ar"] || `مبنى #${p._osmId || "—"}`,
          subtitle: p["addr:street"] || p["addr:district"] || p.building || "مبنى",
          coords: lngLat, type: "مبنى (Building)", height: h.height, heightVerified: h.verified,
          source: p._source || "OpenStreetMap", tags: p,
        });
        return;
      }
      const d = map.queryRenderedFeatures(e.point, { layers: ["district-dots"] });
      if (d.length) {
        const p = d[0].properties as { nameAr: string; nameEn: string; id: string };
        const dist = [...DISTRICTS, ...LANDMARKS].find((x) => x.id === p.id);
        if (dist) { setInfo({ title: dist.nameAr, subtitle: dist.nameEn, coords: [dist.lat, dist.lng], type: dist.type === "city" ? "مدينة" : dist.type === "landmark" ? "معلم" : "مديرية", source: "قائمة إدارية موثقة + OpenStreetMap", tags: {}, }); return; }
      }
      const pl = map.queryRenderedFeatures(e.point, { layers: ["places-layer"] });
      if (pl.length) {
        const p = pl[0].properties as Record<string, string>;
        setInfo({ title: p.name || p["name:ar"] || "مكان", subtitle: p.amenity || p.place || p.natural || "", coords: lngLat, type: "مكان (Place)", source: p._source || "OpenStreetMap", tags: p });
        return;
      }
      // Generic point info
      setInfo({ title: "نقطة جغرافية", subtitle: `${lngLat[1].toFixed(5)}, ${lngLat[0].toFixed(5)}`, coords: lngLat, type: "موقع", source: "إحداثيات فعلية", tags: {} });
    });

    map.on("moveend", () => { fetchOsmData(); });
    return () => { map.remove(); mapRef.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const clearMeasure = () => {
    setMeasurePts([]); setMeasureStats("");
    const src = mapRef.current?.getSource("measure") as maplibregl.GeoJSONSource | undefined;
    src?.setData({ type: "FeatureCollection", features: [] });
  };

  // ---- Layer toggles ----
  useEffect(() => {
    const map = mapRef.current; if (!map || !mapReady) return;
    const vis = (id: string, v: boolean) => { if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", v ? "visible" : "none"); };
    vis("satellite-layer", layers.satellite);
    vis("buildings-3d", layers.buildings);
    vis("buildings-2d", layers.buildings);
    vis("osm-roads-layer", layers.roads); vis("osm-roads-casing", layers.roads);
    vis("ibb-boundary-fill", layers.boundaries); vis("ibb-boundary-line", layers.boundaries);
    vis("district-labels", layers.labels);
    vis("places-layer", layers.facilities);
    vis("osm-water-layer", layers.natural);
    if (layers.terrain) { if (!map.getTerrain()) map.setTerrain({ source: "terrarium", exaggeration: 1.25 }); }
    else map.setTerrain(null);
  }, [layers, mapReady]);

  // ---- Search ----
  const doSearch = async (q: string) => {
    if (!q.trim()) { setResults([]); return; }
    setSearching(true);
    try { const r = await fetch(`/api/search?q=${encodeURIComponent(q)}`); const d = await r.json(); setResults(d.results || []); } catch { setResults([]); }
    setSearching(false);
  };
  useEffect(() => { const t = setTimeout(() => doSearch(query), 450); return () => clearTimeout(t); }, [query]);

  // ---- Actions ----
  const goHome = () => flyTo(IBB_CENTER.lat, IBB_CENTER.lng, IBB_CENTER.zoom, 55, -20);
  const zoomIn = () => mapRef.current?.zoomIn(); const zoomOut = () => mapRef.current?.zoomOut();
  const resetNorth = () => mapRef.current?.resetNorth();
  const togglePitch = () => { const m = mapRef.current; if (!m) return; const p = m.getPitch() > 10 ? 0 : 60; m.easeTo({ pitch: p, duration: 800 }); };

  const locateMe = () => {
    if (!navigator.geolocation) return showToast("الجهاز لا يدعم تحديد الموقع");
    navigator.geolocation.getCurrentPosition((pos) => {
      const { latitude, longitude } = pos.coords;
      const src = mapRef.current?.getSource("user-marker") as maplibregl.GeoJSONSource | undefined;
      src?.setData({ type: "FeatureCollection", features: [{ type: "Feature", geometry: { type: "Point", coordinates: [longitude, latitude] }, properties: {} }] });
      flyTo(latitude, longitude, 15, 45, 0);
      showToast("تم تحديد موقعك");
    }, () => showToast("تعذر تحديد الموقع — تحقق من الأذونات"));
  };

  const screenshot = () => {
    const map = mapRef.current; if (!map) return;
    map.getCanvas().toBlob((blob) => {
      if (!blob) return showToast("تعذر أخذ لقطة");
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob); a.download = "ibb-3d-earth.png"; a.click();
      showToast("تم حفظ اللقطة");
    });
  };

  const shareLink = () => {
    const m = mapRef.current; if (!m) return;
    const c = m.getCenter();
    const url = `${location.origin}${location.pathname}?lat=${c.lat.toFixed(5)}&lng=${c.lng.toFixed(5)}&z=${m.getZoom().toFixed(1)}&p=${m.getPitch().toFixed(0)}&b=${m.getBearing().toFixed(0)}`;
    navigator.clipboard?.writeText(url).then(() => showToast("تم نسخ رابط المشاركة")).catch(() => showToast(url));
  };

  const saveBookmark = async () => {
    const m = mapRef.current; if (!m || !bookmarkName.trim()) return;
    const c = m.getCenter();
    const r = await fetch("/api/bookmarks", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: bookmarkName, lat: c.lat, lng: c.lng, zoom: m.getZoom(), pitch: m.getPitch(), bearing: m.getBearing() }) });
    if (r.ok) { showToast("تم حفظ العلامة"); setBookmarkName(""); setShowBookmarkForm(false); loadBookmarks(); }
  };

  const deleteBookmark = async (id: number) => { await fetch(`/api/bookmarks?id=${id}`, { method: "DELETE" }); loadBookmarks(); };

  const startRoute = async () => {
    const m = mapRef.current; if (!m) return;
    const c = m.getCenter();
    if (!routeFrom) { setRouteFrom([c.lng, c.lat]); showToast("نقطة البداية محددة — انقر «توجيه» مرة أخرى لتحديد الوجهة (مركز الخريطة)"); return; }
    const to: [number, number] = [c.lng, c.lat];
    try {
      const r = await fetch(`/api/route?from=${routeFrom.join(",")}&to=${to.join(",")}`);
      const d = await r.json();
      if (d.available) {
        const src = m.getSource("route-src") as maplibregl.GeoJSONSource;
        src.setData({ type: "FeatureCollection", features: [{ type: "Feature", geometry: d.geometry, properties: {} }] });
        setRouteInfo(`المسافة: ${formatDistance(d.distanceMeters)} — الزمن: ${Math.round(d.durationSeconds / 60)} دقيقة (${d.source})`);
      } else setRouteInfo("لا يوجد مسار متاح بين النقطتين في بيانات الطرق الحالية");
    } catch { setRouteInfo("خدمة التوجيه غير متاحة حالياً"); }
    setRouteFrom(null);
  };

  useEffect(() => {
    let active = true;
    fetch("/api/bookmarks")
      .then((r) => r.json())
      .then((d) => { if (active) setBookmarks(d.bookmarks || []); })
      .catch(() => { /* ignore */ });
    return () => { active = false; };
  }, []);

  // Deep link support
  useEffect(() => {
    const sp = new URLSearchParams(location.search);
    const lat = parseFloat(sp.get("lat") || ""); const lng = parseFloat(sp.get("lng") || "");
    if (!isNaN(lat) && !isNaN(lng) && mapReady) flyTo(lat, lng, parseFloat(sp.get("z") || "14"), parseFloat(sp.get("p") || "0"), parseFloat(sp.get("b") || "0"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapReady]);

  const layerDefs: Array<{ key: keyof LayerState; label: string; icon: React.ReactNode }> = [
    { key: "buildings", label: "المباني ثلاثية الأبعاد", icon: <Building2 size={16} /> },
    { key: "satellite", label: "صور الأقمار الصناعية", icon: <Satellite size={16} /> },
    { key: "terrain", label: "التضاريس (DEM)", icon: <Mountain size={16} /> },
    { key: "roads", label: "الطرق", icon: <Route size={16} /> },
    { key: "boundaries", label: "الحدود الإدارية", icon: <Flag size={16} /> },
    { key: "labels", label: "التسميات", icon: <Landmark size={16} /> },
    { key: "facilities", label: "المرافق العامة", icon: <School size={16} /> },
    { key: "natural", label: "المياه والطبيعة", icon: <Droplets size={16} /> },
  ];

  return (
    <div className={`relative h-screen w-screen overflow-hidden ${dark ? "bg-slate-950" : "bg-slate-100"}`} dir="rtl">
      <div ref={containerRef} className="absolute inset-0" />

      {/* Header */}
      <header className="absolute top-0 inset-x-0 z-20 pointer-events-none">
        <div className="flex items-start gap-2 p-3">
          <div className="pointer-events-auto glass rounded-2xl px-3 py-2 flex items-center gap-2 shadow-xl">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-sky-500 to-emerald-500 grid place-items-center text-white"><Globe size={20} /></div>
            <div>
              <h1 className="text-sm font-bold leading-tight">IBB 3D EARTH</h1>
              <p className="text-[11px] text-slate-300 leading-tight">أرض إب ثلاثية الأبعاد</p>
            </div>
          </div>

          {/* Search */}
          <div className="pointer-events-auto flex-1 max-w-xl relative">
            <div className={`flex items-center gap-2 rounded-2xl px-3 py-2 shadow-xl ${dark ? "glass" : "glass-light text-slate-900"}`}>
              <Search size={18} className="text-sky-400 shrink-0" />
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ابحث عن مديرية، مدينة، قرية، مدرسة، مسجد…" className="bg-transparent outline-none flex-1 text-sm placeholder:text-slate-400" />
              {searching && <Loader2 size={16} className="animate-spin text-sky-400" />}
              {query && <button onClick={() => { setQuery(""); setResults([]); }}><X size={16} /></button>}
            </div>
            {results.length > 0 && (
              <div className={`absolute top-full mt-2 inset-x-0 rounded-2xl shadow-2xl overflow-hidden max-h-72 overflow-y-auto fade-slide-up ${dark ? "glass" : "glass-light text-slate-900"}`}>
                {results.map((r, i) => (
                  <button key={i} onClick={() => { flyTo(r.lat, r.lng, r.zoom, 45, 0); setResults([]); setQuery(r.name); }} className="w-full text-right px-3 py-2.5 hover:bg-sky-500/10 flex items-center gap-2 border-b border-slate-500/10">
                    <MapPin size={15} className="text-amber-400 shrink-0" />
                    <span className="flex-1 min-w-0"><span className="block text-sm font-medium truncate">{r.name}</span><span className="block text-[11px] text-slate-400 truncate">{r.type} • {r.source}</span></span>
                    <ChevronLeft size={14} className="text-slate-400" />
                  </button>
                ))}
              </div>
            )}
          </div>

          <button onClick={() => setMobileMenu(!mobileMenu)} className="pointer-events-auto glass rounded-2xl p-2.5 md:hidden"><Menu size={20} /></button>
        </div>
      </header>

      {/* Right toolbar (RTL: start side) */}
      <div className="absolute top-24 right-3 z-20 flex flex-col gap-2">
        <button title="الرئيسية — نظرة عامة" onClick={goHome} className="glass rounded-xl p-2.5 hover:bg-sky-500/20"><Home size={18} /></button>
        <button title="تكبير" onClick={zoomIn} className="glass rounded-xl p-2.5 hover:bg-sky-500/20"><Plus size={18} /></button>
        <button title="تصغير" onClick={zoomOut} className="glass rounded-xl p-2.5 hover:bg-sky-500/20"><Minus size={18} /></button>
        <button title="إعادة الشمال" onClick={resetNorth} className="glass rounded-xl p-2.5 hover:bg-sky-500/20"><Compass size={18} /></button>
        <button title="ميل الكاميرا" onClick={togglePitch} className="glass rounded-xl p-2.5 hover:bg-sky-500/20"><Navigation size={18} /></button>
        <button title="موقعي" onClick={locateMe} className="glass rounded-xl p-2.5 hover:bg-sky-500/20"><LocateFixed size={18} /></button>
        <button title="لقطة شاشة" onClick={screenshot} className="glass rounded-xl p-2.5 hover:bg-sky-500/20"><Camera size={18} /></button>
        <button title="مشاركة" onClick={shareLink} className="glass rounded-xl p-2.5 hover:bg-sky-500/20"><Share2 size={18} /></button>
        <button title={dark ? "الوضع الفاتح" : "الوضع الداكن"} onClick={() => setDark(!dark)} className="glass rounded-xl p-2.5 hover:bg-sky-500/20">{dark ? <Sun size={18} /> : <Moon size={18} />}</button>
      </div>

      {/* Bottom action bar */}
      <div className="absolute bottom-4 inset-x-0 z-20 flex justify-center pointer-events-none px-3">
        <div className="pointer-events-auto glass rounded-2xl px-2 py-2 flex items-center gap-1 shadow-2xl flex-wrap justify-center max-w-full">
          <button onClick={() => setShowLayers(!showLayers)} className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium ${showLayers ? "bg-sky-500 text-white" : "hover:bg-white/10"}`}><Layers size={16} /> الطبقات</button>
          <button onClick={() => setShowDistricts(!showDistricts)} className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium ${showDistricts ? "bg-sky-500 text-white" : "hover:bg-white/10"}`}><Flag size={16} /> المديريات</button>
          <button onClick={() => { setShowBookmarks(!showBookmarks); loadBookmarks(); }} className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium ${showBookmarks ? "bg-sky-500 text-white" : "hover:bg-white/10"}`}><Bookmark size={16} /> علاماتي</button>
          <button onClick={() => { setMeasureMode(measureMode === "distance" ? "none" : "distance"); clearMeasure(); }} className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium ${measureMode === "distance" ? "bg-rose-500 text-white" : "hover:bg-white/10"}`}><Ruler size={16} /> مسافة</button>
          <button onClick={() => { setMeasureMode(measureMode === "area" ? "none" : "area"); clearMeasure(); }} className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium ${measureMode === "area" ? "bg-rose-500 text-white" : "hover:bg-white/10"}`}><Gauge size={16} /> مساحة</button>
          <button onClick={startRoute} className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium hover:bg-white/10"><Route size={16} /> توجيه</button>
          <button onClick={() => setShowBookmarkForm(true)} className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium hover:bg-white/10"><BookmarkPlus size={16} /> حفظ موقع</button>
          <button onClick={() => setShowAbout(true)} className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium hover:bg-white/10"><Info size={16} /> حول البيانات</button>
        </div>
      </div>

      {/* Status bar */}
      <div className="absolute bottom-20 left-3 z-20 glass rounded-xl px-3 py-2 text-[11px] leading-relaxed max-w-[260px]">
        <div className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" /> بيانات حقيقية: OpenStreetMap + Overpass</div>
        <div className="text-slate-300">{coords ? `${coords[0].toFixed(5)}, ${coords[1].toFixed(5)}` : "حرّك المؤشر"}</div>
        <div className="text-slate-300">الارتفاع: {elevation !== null ? `${elevation.toFixed(0)} م` : "—"}</div>
        <div className="text-slate-300 flex items-center gap-1">{loadingBuildings ? <Loader2 size={11} className="animate-spin" /> : <Building2 size={11} />} مبانٍ مرئية: {buildingCount}</div>
        {measureStats && <div className="text-rose-300 font-medium">{measureStats}</div>}
        {routeInfo && <div className="text-emerald-300">{routeInfo}</div>}
        {measureMode !== "none" && <button onClick={clearMeasure} className="text-rose-300 underline">مسح القياس</button>}
      </div>

      {/* Layers panel */}
      {showLayers && (
        <div className={`absolute top-24 left-3 z-30 w-64 rounded-2xl shadow-2xl p-3 fade-slide-up ${dark ? "glass" : "glass-light text-slate-900"}`}>
          <div className="flex items-center justify-between mb-2"><h3 className="font-bold text-sm flex items-center gap-1.5"><Layers size={15} /> طبقات الخريطة</h3><button onClick={() => setShowLayers(false)}><X size={16} /></button></div>
          {layerDefs.map((l) => (
            <button key={l.key} onClick={() => setLayers({ ...layers, [l.key]: !layers[l.key] })} className="w-full flex items-center justify-between px-2 py-2 rounded-xl hover:bg-white/10 text-sm">
              <span className="flex items-center gap-2">{l.icon} {l.label}</span>
              {layers[l.key] ? <Eye size={16} className="text-emerald-400" /> : <EyeOff size={16} className="text-slate-400" />}
            </button>
          ))}
          <div className="border-t border-slate-500/20 mt-2 pt-2">
            <button onClick={() => setLowPerf(!lowPerf)} className="w-full flex items-center justify-between px-2 py-2 rounded-xl hover:bg-white/10 text-sm">
              <span className="flex items-center gap-2"><Zap size={16} /> وضع الأداء المنخفض</span>
              <span className={`text-xs px-2 py-0.5 rounded-full ${lowPerf ? "bg-amber-500 text-white" : "bg-slate-500/30"}`}>{lowPerf ? "مفعّل" : "متوقف"}</span>
            </button>
            {lowPerf && <p className="text-[11px] text-slate-400 px-2">يقلل التفاصيل ويعطّل التضاريس الثقيلة على الأجهزة الضعيفة. أعد التحميل لتطبيق كامل.</p>}
          </div>
        </div>
      )}

      {/* Districts panel */}
      {showDistricts && (
        <div className={`absolute top-24 left-3 z-30 w-72 rounded-2xl shadow-2xl p-3 fade-slide-up max-h-[70vh] overflow-y-auto ${dark ? "glass" : "glass-light text-slate-900"}`}>
          <div className="flex items-center justify-between mb-2"><h3 className="font-bold text-sm flex items-center gap-1.5"><Flag size={15} /> مديريات محافظة إب</h3><button onClick={() => setShowDistricts(false)}><X size={16} /></button></div>
          <p className="text-[11px] text-slate-400 mb-2">إحداثيات حقيقية موثقة — انقر للانتقال</p>
          {DISTRICTS.map((d) => (
            <button key={d.id} onClick={() => { flyTo(d.lat, d.lng, d.zoom, 50, 0); setShowDistricts(false); }} className="w-full text-right px-2 py-2 rounded-xl hover:bg-white/10">
              <span className="block text-sm font-medium">{d.nameAr}</span>
              <span className="block text-[11px] text-slate-400">{d.nameEn} • {d.lat.toFixed(3)}, {d.lng.toFixed(3)}</span>
            </button>
          ))}
          <h4 className="font-bold text-xs mt-3 mb-1 text-amber-300">معالم بارزة</h4>
          {LANDMARKS.map((d) => (
            <button key={d.id} onClick={() => { flyTo(d.lat, d.lng, d.zoom, 50, 0); setShowDistricts(false); }} className="w-full text-right px-2 py-2 rounded-xl hover:bg-white/10">
              <span className="block text-sm font-medium">{d.nameAr}</span>
              <span className="block text-[11px] text-slate-400">{d.nameEn}</span>
            </button>
          ))}
        </div>
      )}

      {/* Bookmarks panel */}
      {showBookmarks && (
        <div className={`absolute top-24 left-3 z-30 w-72 rounded-2xl shadow-2xl p-3 fade-slide-up max-h-[70vh] overflow-y-auto ${dark ? "glass" : "glass-light text-slate-900"}`}>
          <div className="flex items-center justify-between mb-2"><h3 className="font-bold text-sm flex items-center gap-1.5"><Bookmark size={15} /> علاماتي المحفوظة</h3><button onClick={() => setShowBookmarks(false)}><X size={16} /></button></div>
          {bookmarks.length === 0 && <p className="text-xs text-slate-400">لا توجد علامات بعد — احفظ موقعك الأول.</p>}
          {bookmarks.map((b) => (
            <div key={b.id} className="flex items-center gap-1 px-2 py-2 rounded-xl hover:bg-white/10">
              <button onClick={() => flyTo(b.lat, b.lng, b.zoom || 14, b.pitch || 0, b.bearing || 0)} className="flex-1 text-right">
                <span className="block text-sm font-medium">{b.name}</span>
                <span className="block text-[11px] text-slate-400">{b.lat.toFixed(4)}, {b.lng.toFixed(4)}</span>
              </button>
              <button onClick={() => deleteBookmark(b.id)} className="text-rose-400 p-1"><Trash2 size={15} /></button>
            </div>
          ))}
        </div>
      )}

      {/* Feature info panel */}
      {info && (
        <div className={`absolute bottom-24 right-3 z-30 w-80 max-w-[calc(100vw-24px)] rounded-2xl shadow-2xl p-4 fade-slide-up ${dark ? "glass" : "glass-light text-slate-900"}`}>
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="font-bold text-base leading-tight">{info.title}</h3>
              <p className="text-xs text-slate-400">{info.subtitle} • {info.type}</p>
            </div>
            <button onClick={() => setInfo(null)} className="p-1"><X size={16} /></button>
          </div>
          <dl className="mt-3 space-y-1.5 text-xs">
            <div className="flex justify-between"><dt className="text-slate-400">الإحداثيات</dt><dd dir="ltr">{info.coords[1].toFixed(5)}, {info.coords[0].toFixed(5)}</dd></div>
            {info.height !== undefined && (
              <div className="flex justify-between"><dt className="text-slate-400">الارتفاع</dt><dd>{info.height.toFixed(1)} م {info.heightVerified ? <span className="text-emerald-400">(موثّق)</span> : <span className="text-amber-400">(تقديري)</span>}</dd></div>
            )}
            <div className="flex justify-between"><dt className="text-slate-400">المصدر</dt><dd>{info.source}</dd></div>
          </dl>
          {Object.keys(info.tags).length > 0 && (
            <div className="mt-3 max-h-32 overflow-y-auto border-t border-slate-500/20 pt-2">
              {Object.entries(info.tags).filter(([k]) => !k.startsWith("_")).slice(0, 12).map(([k, v]) => (
                <div key={k} className="flex justify-between text-[11px] py-0.5"><span className="text-slate-400">{k}</span><span className="truncate max-w-[55%]">{v}</span></div>
              ))}
            </div>
          )}
          <div className="flex gap-2 mt-3">
            <button onClick={() => { setShowBookmarkForm(true); setBookmarkName(info.title); }} className="flex-1 bg-sky-500 hover:bg-sky-600 text-white text-xs font-medium py-2 rounded-xl flex items-center justify-center gap-1"><BookmarkPlus size={14} /> حفظ</button>
            <button onClick={() => { navigator.clipboard?.writeText(`${info.coords[1]},${info.coords[0]}`); showToast("تم نسخ الإحداثيات"); }} className="flex-1 bg-white/10 hover:bg-white/20 text-xs font-medium py-2 rounded-xl">نسخ الإحداثيات</button>
          </div>
        </div>
      )}

      {/* Bookmark form modal */}
      {showBookmarkForm && (
        <div className="absolute inset-0 z-40 bg-black/50 grid place-items-center p-4">
          <div className={`w-full max-w-sm rounded-2xl p-5 fade-slide-up ${dark ? "glass" : "glass-light text-slate-900"}`}>
            <h3 className="font-bold mb-3 flex items-center gap-2"><BookmarkPlus size={18} /> حفظ الموقع الحالي</h3>
            <input value={bookmarkName} onChange={(e) => setBookmarkName(e.target.value)} placeholder="اسم العلامة (مثال: حي السلام)" className="w-full rounded-xl px-3 py-2.5 text-sm bg-white/10 outline-none border border-slate-500/30" />
            <div className="flex gap-2 mt-4">
              <button onClick={saveBookmark} className="flex-1 bg-sky-500 text-white py-2.5 rounded-xl text-sm font-medium">حفظ</button>
              <button onClick={() => setShowBookmarkForm(false)} className="flex-1 bg-white/10 py-2.5 rounded-xl text-sm">إلغاء</button>
            </div>
          </div>
        </div>
      )}

      {/* About / data coverage modal */}
      {showAbout && (
        <div className="absolute inset-0 z-40 bg-black/60 grid place-items-center p-4 overflow-y-auto">
          <div className={`w-full max-w-lg rounded-2xl p-6 fade-slide-up my-8 ${dark ? "glass" : "glass-light text-slate-900"}`}>
            <div className="flex items-center justify-between"><h3 className="font-bold text-lg">حول البيانات والتغطية</h3><button onClick={() => setShowAbout(false)}><X size={18} /></button></div>
            <div className="mt-4 space-y-3 text-sm leading-relaxed">
              <p className="flex gap-2"><CheckCircle2 size={16} className="text-emerald-400 shrink-0 mt-0.5" /> <span><b>المباني والطرق والأماكن:</b> بيانات حقيقية من OpenStreetMap عبر Overpass API — تُحمّل حسب نطاق العرض فقط، وليست بيانات وهمية.</span></p>
              <p className="flex gap-2"><CheckCircle2 size={16} className="text-emerald-400 shrink-0 mt-0.5" /> <span><b>التضاريس:</b> نموذج ارتفاع رقمي حقيقي (Terrarium DEM) يعرض جبال ووديان إب الفعلية.</span></p>
              <p className="flex gap-2"><CheckCircle2 size={16} className="text-emerald-400 shrink-0 mt-0.5" /> <span><b>الأقمار الصناعية:</b> صور Esri World Imagery (مرخّصة مع إسناد) — قابلة للتبديل من الإعدادات.</span></p>
              <p className="flex gap-2"><CheckCircle2 size={16} className="text-emerald-400 shrink-0 mt-0.5" /> <span><b>المديريات:</b> {DISTRICTS.length} مديرية بإحداثيات حقيقية موثقة + {LANDMARKS.length} معالم.</span></p>
              <p className="flex gap-2"><AlertTriangle size={16} className="text-amber-400 shrink-0 mt-0.5" /> <span><b>حدود معروفة:</b> ارتفاعات المباني تقديرية ما لم تتوفر وسم <code dir="ltr">height</code> في OSM (تُعلَّم «موثّق» عند توفرها). تغطية المباني تختلف بين الأحياء. لا توجد صور شوارع (Street View) — لا ندّعي تغطيتها.</span></p>
              <p className="text-xs text-slate-400">الإسناد: © OpenStreetMap contributors (ODbL) • Esri World Imagery • Terrarium DEM • OSRM • Open-Meteo. آخر تحديث للبيانات: لحظي من المصادر.</p>
            </div>
            <button onClick={() => setShowAbout(false)} className="w-full mt-5 bg-sky-500 text-white py-2.5 rounded-xl text-sm font-medium">إغلاق</button>
          </div>
        </div>
      )}

      {toast && <div className="absolute top-20 left-1/2 -translate-x-1/2 z-50 glass rounded-xl px-4 py-2 text-sm fade-slide-up shadow-2xl">{toast}</div>}
      {!mapReady && <div className="absolute inset-0 z-10 grid place-items-center bg-slate-950/80"><div className="text-center"><Loader2 size={36} className="animate-spin mx-auto text-sky-400" /><p className="mt-3 text-sm">جاري تحميل خريطة إب ثلاثية الأبعاد…</p></div></div>}
    </div>
  );
}
