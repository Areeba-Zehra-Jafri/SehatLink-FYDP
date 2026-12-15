import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

export default function ProtectedRoute(){
  const {user,ready}=useAuth();const location=useLocation();
  if(!ready)return <div className="loading-page">Checking your session…</div>;
  if(!user)return <Navigate to="/login" replace state={{from:location.pathname}}/>;
  if(user.role?.toLowerCase()!=="patient")return <section className="patient-page"><h1>Patient account required</h1><p>This section is for patient accounts. Sign out and use the appropriate SehatLink portal for your account.</p></section>;
  return <Outlet/>;
}
