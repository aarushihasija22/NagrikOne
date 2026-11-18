'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Layers, Flame, MapPin } from 'lucide-react';
import { useTranslation } from '@/lib/i18n';

interface PublicIssue {
  id: string;
  category: string;
  status: string;
  score: number;
  priority_band: string;
  address: string;
  lat: number;
  lng: number;
  photo_url?: string | null;
}

interface PublicIssueMapProps {
  issues: PublicIssue[];
  selectedId: string | null;
  onSelectIssue: (id: string) => void;
}

export default function PublicIssueMap({
  issues,
  selectedId,
  onSelectIssue,
}: PublicIssueMapProps) {
  const { t } = useTranslation();
  const mapRef = useRef<HTMLDivElement>(null);
  const leafletMap = useRef<any>(null);
  const layerGroupRef = useRef<any>(null);
  const [viewMode, setViewMode] = useState<'pins' | 'heatmap'>('pins');

  useEffect(() => {
    let isMounted = true;

    async function initMap() {
      if (!mapRef.current) return;
      if (leafletMap.current) return;

      const L = (await import('leaflet')).default;

      if (!isMounted || !mapRef.current) return;

      // Safely dismantle any existing Leaflet map instance before creating a new one
      const existingMap = leafletMap.current || (mapRef.current as any)?._leaflet_map_instance;
      if (existingMap) {
        try {
          existingMap.remove();
        } catch {}
        leafletMap.current = null;
        if (mapRef.current) {
          (mapRef.current as any)._leaflet_map_instance = null;
        }
      }

      // If an orphaned ID is present on an empty recycled container without a live map, clear it safely
      if (mapRef.current && (mapRef.current as any)._leaflet_id && !(mapRef.current as any)._leaflet_map_instance && !leafletMap.current) {
        (mapRef.current as any)._leaflet_id = null;
      }

      if (!document.getElementById('leaflet-css')) {
        const link = document.createElement('link');
        link.id = 'leaflet-css';
        link.rel = 'stylesheet';
        link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
        document.head.appendChild(link);
      }

      const defaultLat = issues[0]?.lat || 28.4722;
      const defaultLng = issues[0]?.lng || 77.0871;

      const map = L.map(mapRef.current, {
        zoomControl: true,
      }).setView([defaultLat, defaultLng], 14);

      // Store authoritative reference on both ref and container DOM node for safe lifecycle tracking
      leafletMap.current = map;
      (mapRef.current as any)._leaflet_map_instance = map;

      // If the component was unmounted while L.map was initializing, destroy it immediately
      if (!isMounted) {
        map.remove();
        leafletMap.current = null;
        if (mapRef.current) {
          (mapRef.current as any)._leaflet_map_instance = null;
        }
        return;
      }

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors',
        maxZoom: 19,
      }).addTo(map);

      const layerGroup = L.layerGroup().addTo(map);
      layerGroupRef.current = layerGroup;

      renderLayers(L, map, layerGroup, viewMode);

      map.on('zoomend', () => {
        if (!isMounted) return;
        renderLayers(L, map, layerGroup, viewMode);
      });
    }

    initMap();

    return () => {
      isMounted = false;
      const existingMap = leafletMap.current || (mapRef.current as any)?._leaflet_map_instance;
      if (existingMap) {
        try {
          existingMap.remove();
        } catch {}
        leafletMap.current = null;
        if (mapRef.current) {
          (mapRef.current as any)._leaflet_map_instance = null;
        }
      }
      layerGroupRef.current = null;
    };
  }, []);

  // Re-render when viewMode, issues, or selectedId change
  useEffect(() => {
    if (!leafletMap.current || !layerGroupRef.current) return;
    import('leaflet').then(({ default: L }) => {
      if (leafletMap.current && layerGroupRef.current) {
        renderLayers(L, leafletMap.current, layerGroupRef.current, viewMode);
      }
    });
  }, [viewMode, issues, selectedId]);

  function renderLayers(L: any, map: any, layerGroup: any, mode: 'pins' | 'heatmap') {
    layerGroup.clearLayers();
    if (!issues || issues.length === 0) return;

    const zoom = map.getZoom();

    if (mode === 'heatmap') {
      // Heatmap view: Render layered semi-transparent intensity circles
      issues.forEach((issue) => {
        if (typeof issue.lat !== 'number' || typeof issue.lng !== 'number') return;
        const isHigh = issue.score >= 70;
        const isMed = issue.score >= 40 && issue.score < 70;
        const color = isHigh ? '#DC2626' : isMed ? '#EA580C' : '#16A34A';
        const radius = isHigh ? 120 : isMed ? 80 : 50;

        // Outer glow
        L.circle([issue.lat, issue.lng], {
          radius: radius,
          color: color,
          weight: 0,
          fillColor: color,
          fillOpacity: 0.25,
        }).addTo(layerGroup);

        // Core intensity
        L.circle([issue.lat, issue.lng], {
          radius: radius * 0.45,
          color: color,
          weight: 1,
          fillColor: color,
          fillOpacity: 0.65,
        }).addTo(layerGroup);
      });
      return;
    }

    // Pins Mode with Proximity Clustering when zoomed out (< 13)
    if (zoom < 13) {
      // Group nearby markers into clusters
      const clusters: { lat: number; lng: number; count: number; maxScore: number; issues: PublicIssue[] }[] = [];
      const threshold = 0.015; // lat/lng cluster radius at low zoom

      issues.forEach((issue) => {
        if (typeof issue.lat !== 'number' || typeof issue.lng !== 'number') return;
        let added = false;
        for (const cl of clusters) {
          const d = Math.hypot(cl.lat - issue.lat, cl.lng - issue.lng);
          if (d < threshold) {
            cl.count += 1;
            cl.maxScore = Math.max(cl.maxScore, issue.score);
            cl.issues.push(issue);
            added = true;
            break;
          }
        }
        if (!added) {
          clusters.push({
            lat: issue.lat,
            lng: issue.lng,
            count: 1,
            maxScore: issue.score,
            issues: [issue],
          });
        }
      });

      clusters.forEach((cl) => {
        if (cl.count > 1) {
          const isHigh = cl.maxScore >= 70;
          const isMed = cl.maxScore >= 40 && cl.maxScore < 70;
          const bgColor = isHigh ? '#DC2626' : isMed ? '#D97706' : '#16A34A';

          const clusterHtml = `
            <div style="
              background-color: ${bgColor};
              color: white;
              width: 38px;
              height: 38px;
              border-radius: 50%;
              display: flex;
              flex-direction: column;
              align-items: center;
              justify-content: center;
              font-weight: 900;
              font-size: 11px;
              border: 3px solid white;
              box-shadow: 0 4px 10px rgba(0,0,0,0.35);
              cursor: pointer;
              transform: translate(-50%, -50%);
            ">
              <span>${cl.count}</span>
            </div>
          `;

          const icon = L.divIcon({
            html: clusterHtml,
            className: 'custom-cluster-marker',
            iconSize: [38, 38],
          });

          const m = L.marker([cl.lat, cl.lng], { icon }).addTo(layerGroup);
          m.on('click', () => {
            map.setView([cl.lat, cl.lng], zoom + 2);
          });
          return;
        }

        // Single issue in cluster
        renderSingleMarker(L, cl.issues[0], layerGroup);
      });
      return;
    }

    // Full Zoom individual pins
    issues.forEach((issue) => {
      renderSingleMarker(L, issue, layerGroup);
    });
  }

  function renderSingleMarker(L: any, issue: PublicIssue, layerGroup: any) {
    if (typeof issue.lat !== 'number' || typeof issue.lng !== 'number') return;

    const isHigh = issue.score >= 70;
    const isMed = issue.score >= 40 && issue.score < 70;
    const bgColor = isHigh ? '#DC2626' : isMed ? '#D97706' : '#16A34A';
    const isSelected = selectedId === issue.id;

    const customHtml = `
      <div style="
        background-color: ${bgColor};
        color: white;
        width: ${isSelected ? '36px' : '28px'};
        height: ${isSelected ? '36px' : '28px'};
        border-radius: 50%;
        display: flex;
        align-items: center;
        justify-content: center;
        font-weight: 800;
        font-size: ${isSelected ? '12px' : '10px'};
        border: 2px solid white;
        box-shadow: 0 2px 6px rgba(0,0,0,0.35);
        cursor: pointer;
        transform: translate(-50%, -50%);
        transition: all 0.2s ease;
      ">
        ${issue.score}
      </div>
    `;

    const icon = L.divIcon({
      html: customHtml,
      className: 'custom-priority-pin',
      iconSize: [isSelected ? 36 : 28, isSelected ? 36 : 28],
    });

    const marker = L.marker([issue.lat, issue.lng], { icon }).addTo(layerGroup);

    const isDemo = Boolean((issue as any).is_demo || (issue as any).reasoning_key?.is_demo || (issue as any).reasons_text?.includes('[DEMO DATA]'));

    const popupContent = `
      <div style="min-width: 190px; font-family: sans-serif; padding: 2px;">
        ${
          issue.photo_url
            ? `<img src="${issue.photo_url}" style="width:100%; height:90px; object-fit:cover; border-radius:6px; margin-bottom:6px;" alt="${issue.category}" />`
            : ''
        }
        <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 2px;">
          <span style="font-size: 11px; font-weight: 800; text-transform: uppercase; color: ${bgColor};">
            ${issue.category.replace('_', ' ')} • Score ${issue.score}
          </span>
          ${isDemo ? '<span style="font-size: 9px; font-weight: 800; background-color: #FEF3C7; color: #92400E; border: 1px solid #FCD34D; padding: 1px 4px; border-radius: 4px;">Demo data</span>' : ''}
        </div>
        <div style="font-size: 12px; font-weight: 600; color: #1e293b; margin-top: 2px;">
          ${issue.address}
        </div>
        <div style="font-size: 10px; color: #64748b; margin-top: 4px;">
          Status: <strong>${issue.status}</strong>
        </div>
        <div style="margin-top: 6px; padding-top: 4px; border-top: 1px solid #e2e8f0;">
          <a href="/issues/${issue.id}" style="font-size: 11px; font-weight: 700; color: #1E3A8A; text-decoration: none;">
            View Details & Timeline &rarr;
          </a>
        </div>
      </div>
    `;

    marker.bindPopup(popupContent);
    marker.on('click', () => {
      onSelectIssue(issue.id);
    });
  }

  return (
    <div className="relative w-full h-full min-h-[380px] rounded-xl overflow-hidden border border-slate-200 shadow-xs">
      {/* Pins vs Heatmap Toggle Control */}
      <div className="absolute top-3 right-3 z-[1000] bg-white/95 backdrop-blur-xs border border-slate-300 rounded-lg shadow-md p-1 flex items-center gap-1">
        <button
          type="button"
          onClick={() => setViewMode('pins')}
          className={`flex items-center gap-1 px-2.5 py-1 text-xs font-bold rounded-md transition-colors ${
            viewMode === 'pins'
              ? 'bg-[#1E3A8A] text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <MapPin className="w-3.5 h-3.5" />
          <span>{t('map.view_pins')}</span>
        </button>
        <button
          type="button"
          onClick={() => setViewMode('heatmap')}
          className={`flex items-center gap-1 px-2.5 py-1 text-xs font-bold rounded-md transition-colors ${
            viewMode === 'heatmap'
              ? 'bg-red-600 text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Flame className="w-3.5 h-3.5" />
          <span>{t('map.view_heatmap')}</span>
        </button>
      </div>

      <div ref={mapRef} className="w-full h-full" />
    </div>
  );
}
