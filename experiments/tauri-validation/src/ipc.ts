import {invoke} from '@tauri-apps/api/core'
export type Book={id:string;title:string;kind:string;path:string}
export type Region={pageNumber:number;x:number;y:number;width:number;height:number;pageWidth:number;pageHeight:number}
export type Mark={id:string;bookId:string;quote:string|null;color:'gold'|'green'|'blue';regions:Region[]}
export const api={
 info:()=>invoke<{dataRoot:string;sqlite:string;autoProbe:string|null;autoBooks:string|null;fileTransport:string}>('probe_info'),
 books:()=>invoke<Book[]>('list_books'),
 import:(source:string)=>invoke<Book>('import_artifact',{source}),
 bytes:(id:string)=>invoke<ArrayBuffer>('read_artifact',{id}),
 save:(mark:Mark)=>invoke<void>('save_highlight',{mark}),
 marks:(bookId:string)=>invoke<Mark[]>('list_highlights',{bookId}),
 note:(markId:string,content:string)=>invoke<void>('add_note',{markId,content}),
 remove:(id:string)=>invoke<void>('delete_highlight',{id}),
 seed:()=>invoke('seed_corpus'),
 search:(query:string)=>invoke<[string,string,string][]>('search',{query}),
 detect:(bytes:Uint8Array)=>invoke<{width:number;height:number;bands:{x:number;y:number;width:number;height:number}[];elapsedMs:number}>('detect_lines',bytes),
 cancel:()=>invoke<void>('cancel_detection'),
 record:(payload:unknown)=>invoke<void>('record_evidence',{payload})
}
