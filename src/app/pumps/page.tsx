"use client";
import {useEffect,useState} from "react";
import Nav from "@/components/Nav";
export default function PumpsPage(){
 const [records,setRecords]=useState<any[]>([]), [products,setProducts]=useState<any[]>([]);
 const [error,setError]=useState(""), [loading,setLoading]=useState(true);
 useEffect(()=>{async function load(){try{const res=await fetch("/api/pumps",{cache:"no-store"});const d=await res.json();if(!res.ok)throw new Error(d.error);setRecords(d.records);setProducts(d.products);}catch(e:any){setError(e.message);}finally{setLoading(false);}}void load();},[]);
 function name(id:string){return products.find(p=>p.id===id)?.fields["Product Name"]||id||"Unknown product";}
 function table(title:string,group:string[]){const rows=records.filter(r=>group.includes(r.fields.Location)).sort((a,b)=>name(a.fields["Pump Product"]?.[0]).localeCompare(name(b.fields["Pump Product"]?.[0])));return <div className="card"><h2>{title}</h2><table><thead><tr><th>Product Name</th><th>Pump ID</th><th>Serial Number</th><th>Location</th><th>Notes</th></tr></thead><tbody>{rows.map(r=><tr key={r.id}><td>{name(r.fields["Pump Product"]?.[0])}</td><td>{r.fields["Pump ID"]}</td><td>{r.fields.NDC}</td><td>{r.fields.Location}</td><td>{r.fields.Notes}</td></tr>)}</tbody></table>{!rows.length&&<p>{loading?"Loading pumps...":error?"Unable to load pumps: "+error:"No pumps in this group."}</p>}</div>;}
 return <main className="container"><Nav/>{table("Pumps in Pharmacy",["Pharmacy"])}{table("Pumps Outside Pharmacy",["Patient","Suite","On-Call Bag"])}</main>;
}
