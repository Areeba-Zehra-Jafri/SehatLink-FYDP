import L from "leaflet";
import { MapContainer, Marker, Popup, TileLayer } from "react-leaflet";
import { Link } from "react-router-dom";
import "leaflet/dist/leaflet.css";
import markerIcon from "leaflet/dist/images/marker-icon.png";
import markerIcon2x from "leaflet/dist/images/marker-icon-2x.png";
import markerShadow from "leaflet/dist/images/marker-shadow.png";

type Facility = {
  facility_id?: string;
  facility_name?: string;
  area?: string | null;
  distance_km?: number | string;
  latitude?: number | string | null;
  longitude?: number | string | null;
  location_verification?: string | null;
};

L.Icon.Default.mergeOptions({ iconRetinaUrl: markerIcon2x, iconUrl: markerIcon, shadowUrl: markerShadow });

export default function NearbyMap({ position, facilities }: { position: { lat: number; lng: number }; facilities: Facility[] }) {
  return <div className="map-wrap"><MapContainer center={[position.lat, position.lng]} zoom={12} scrollWheelZoom={false} className="nearby-map">
    <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
    <Marker position={[position.lat, position.lng]}><Popup>Your current search location</Popup></Marker>
    {facilities.filter(f => f.latitude != null && f.longitude != null).map(f => <Marker key={f.facility_id} position={[Number(f.latitude), Number(f.longitude)]}>
      <Popup><div className="map-popup"><strong>{f.facility_name}</strong><small>{f.area || "Area not provided"} · {f.distance_km} km away</small><Link to={`/hospitals/${f.facility_id}`}>View facility</Link></div></Popup>
    </Marker>)}
  </MapContainer></div>;
}
