export default function BrandLogo({size=20}:{size?:number}){
 return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
  <rect x="4" y="6.5" width="16" height="13" rx="3" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round"/>
  <path d="M10.2 10 15.6 13 10.2 16Z" fill="currentColor" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round"/>
  <path d="M8 6.5V4M12 6.5V4M16 6.5V4" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round"/>
 </svg>;
}
