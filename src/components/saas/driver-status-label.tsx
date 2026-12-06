const labels={available:'Disponible',unavailable:'Indisponible',inactive:'Inactif'} as const;
const styles={available:'bg-teal-100 text-teal-900 dark:bg-teal-950 dark:text-teal-200',unavailable:'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200',inactive:'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200'} as const;
export default function DriverStatusLabel({status}:{status:keyof typeof labels}){
 return <span className={'inline-flex rounded-full px-3 py-1 text-xs font-medium '+styles[status]}>{labels[status]}</span>;
}
