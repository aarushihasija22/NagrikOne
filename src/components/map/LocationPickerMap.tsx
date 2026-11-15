'use client';

import React, { useEffect, useRef, useState } from 'react';
import { MapPin, Navigation } from 'lucide-react';

interface LocationPickerProps {
  initialLat: number;
  initialLng: number;
  photoLat?: number | null;
  photoLng?: number | null;
  onLocationChange: (lat: number, lng: number) => void;
}

export default function LocationPickerMap({
  initialLat,
  initialLng,
  photoLat,
  photoLng,
  onLocationChange,
}: LocationPickerProps) {
  const mapRef = useRef<HTMLDivElement>(null);
  const leafletMap = useRef<any>(null);
  const markerRef = useRef<any>(null);
  const circleRef = useRef<any>(null);
  const [currentCoords, setCurrentCoords] = useState<{ lat: number; lng: number }>({
    lat: initialLat,
    lng: initialLng,
  });

  useEffect(() => {
    let isMounted = true;

    async function initMap() {
      if (!mapRef.current || leafletMap.current) return;

      const L = (await import('leaflet')).default;
      // Import leaflet CSS
      if (!document.getElementById('leaflet-css')) {
        const link = document.createElement('link');
        link.id = 'leaflet-css';
        link.rel = 'stylesheet';
        link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
        document.head.appendChild(link);
      }

      // Default Leaflet icon fix
      delete (L.Icon.Default.prototype as any)._getIconUrl;
      L.Icon.Default.mergeOptions({
        iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
        iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
        shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
      });

      if (!isMounted || !mapRef.current) return;

      const map = L.map(mapRef.current).setView([initialLat, initialLng], 16);
      leafletMap.current = map;

      // Free OpenStreetMap tiles
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors',
        maxZoom: 19,
      }).addTo(map);

      // If photo has GPS, draw 100m tolerance circle
      if (photoLat && photoLng) {
        circleRef.current = L.circle([photoLat, photoLng], {
          radius: 100,
          color: '#16A34A',
          fillColor: '#16A34A',
          fillOpacity: 0.12,
          dashArray: '4, 4',
        }).addTo(map);
      }

      // Custom Draggable Pin
      const marker = L.marker([initialLat, initialLng], {
        draggable: true,
      }).addTo(map);
      markerRef.current = marker;

      marker.on('dragend', () => {
        const pos = marker.getLatLng();
        const lat = Number(pos.lat.toFixed(6));
        const lng = Number(pos.lng.toFixed(6));
        setCurrentCoords({ lat, lng });
        onLocationChange(lat, lng);
      });
    }

    initMap();

    return () => {
      isMounted = false;
      if (leafletMap.current) {
        leafletMap.current.remove();
        leafletMap.current = null;
      }
    };
  }, []);

  const handleUseMyLocation = () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        setCurrentCoords({ lat, lng });
        onLocationChange(lat, lng);
        if (leafletMap.current) {
          leafletMap.current.setView([lat, lng], 17);
        }
        if (markerRef.current) {
          markerRef.current.setLatLng([lat, lng]);
        }
      },
      (err) => {
        console.warn('Geolocation error:', err.message);
      },
      { enableHighAccuracy: true }
    );
  };

  return (
    <div className="flex flex-col w-full space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-xs text-slate-500 font-medium">
          Drag the pin to adjust position
        </span>
        <button
          type="button"
          onClick={handleUseMyLocation}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-[#1E3A8A] bg-blue-50 hover:bg-blue-100 rounded-md transition-colors border border-blue-200"
        >
          <Navigation className="w-3.5 h-3.5" />
          <span>Use my current location</span>
        </button>
      </div>

      <div className="relative h-64 sm:h-72 w-full rounded-xl overflow-hidden border border-slate-300 shadow-xs">
        <div ref={mapRef} className="w-full h-full" />
      </div>

      <div className="flex items-center justify-between text-[11px] text-slate-500 px-1">
        <span>Selected: {currentCoords.lat.toFixed(5)}, {currentCoords.lng.toFixed(5)}</span>
        {photoLat && photoLng && (
          <span className="text-green-700 font-medium">
            100 m verified circle shown
          </span>
        )}
      </div>
    </div>
  );
}
