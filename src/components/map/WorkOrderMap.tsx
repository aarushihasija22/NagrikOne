'use client';

import React, { useEffect, useRef } from 'react';
import 'leaflet/dist/leaflet.css';

interface RouteStop {
  id: string;
  seq: number;
  category: string;
  severity: string;
  address: string;
  score: number;
  lat: number;
  lng: number;
  distanceFromPrevMeters: number;
}

interface WorkOrderMapProps {
  stops: RouteStop[];
}

export default function WorkOrderMap({ stops }: WorkOrderMapProps) {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<any>(null);

  useEffect(() => {
    let isMounted = true;

    async function initMap() {
      if (!mapContainerRef.current) return;

      // Clean up previous instance
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }

      const L = (await import('leaflet')).default;

      if (!isMounted || !mapContainerRef.current) return;

      const centerLat = stops[0]?.lat || 28.4722;
      const centerLng = stops[0]?.lng || 77.0871;

      const map = L.map(mapContainerRef.current, {
        center: [centerLat, centerLng],
        zoom: 14,
        zoomControl: true,
      });

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors',
        maxZoom: 19,
      }).addTo(map);

      const latlngs: [number, number][] = [];

      stops.forEach((stop) => {
        if (!stop.lat || !stop.lng) return;
        latlngs.push([stop.lat, stop.lng]);

        const markerIcon = L.divIcon({
          className: 'work-order-marker',
          html: `<div style="
            width: 28px;
            height: 28px;
            background: #1E3A8A;
            border: 2px solid white;
            border-radius: 50%;
            color: white;
            font-weight: 800;
            font-size: 11px;
            display: flex;
            align-items: center;
            justify-content: center;
            box-shadow: 0 2px 6px rgba(0,0,0,0.35);
          ">${stop.seq}</div>`,
          iconSize: [28, 28],
          iconAnchor: [14, 14],
        });

        const popupContent = `
          <div style="font-family: inherit; font-size: 12px; line-height: 1.4; padding: 2px;">
            <div style="font-weight: 800; color: #1E3A8A; text-transform: uppercase;">Stop #${stop.seq}: ${stop.category.replace('_', ' ')}</div>
            <div style="font-weight: 600; color: #334155; margin-top: 2px;">${stop.address}</div>
            <div style="font-size: 11px; color: #64748B; margin-top: 4px;">Score: ${stop.score} • Severity: ${stop.severity}</div>
            ${stop.distanceFromPrevMeters > 0 ? `<div style="font-size: 10px; color: #16A34A; font-weight: 700; margin-top: 2px;">+${stop.distanceFromPrevMeters}m from prev stop</div>` : ''}
          </div>
        `;

        L.marker([stop.lat, stop.lng], { icon: markerIcon })
          .addTo(map)
          .bindPopup(popupContent);
      });

      // Draw route polyline
      if (latlngs.length > 1) {
        L.polyline(latlngs, {
          color: '#1E3A8A',
          weight: 4,
          opacity: 0.85,
          dashArray: '6, 6',
        }).addTo(map);

        map.fitBounds(L.latLngBounds(latlngs), { padding: [40, 40] });
      }

      mapInstanceRef.current = map;
    }

    initMap();

    return () => {
      isMounted = false;
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
  }, [stops]);

  return <div ref={mapContainerRef} className="w-full h-80 sm:h-96 rounded-xl" />;
}
