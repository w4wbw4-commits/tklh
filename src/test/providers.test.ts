import { describe,it,expect } from 'vitest';
import { createPackage,DEFAULT_EVENT,grand,venueState } from '@/lib/tklhPackages';
import { CATALOG } from '@/data/tklhCatalog';
import { listings,searchListings,addListing } from '@/lib/providers/catalog';
import { defaultStudio } from '@/lib/decorStudio';
describe('single service catalog',()=>{
 it('uses the same inventory and never invents prices',()=>{const s=createPackage('tklh');for(const l of listings(s)){expect(l.price).toBeGreaterThan(0);if(l.ref)expect(l.price).toBe(l.ref.solo);}expect(listings(s).filter(x=>x.category==='hall')).toHaveLength(CATALOG.venues.length);});
 it('ranks a pink kosha and drone search',()=>{const s=createPackage('tklh');const p=searchListings(s,'كوشة وردي','all','fit',null)[0];expect(p.slot).toBe('kosha');expect(p.ref?.colors).toContain('pink');expect(searchListings(s,'درون','all','fit',null)[0].value).toBe('pm3');});
 it('handles categories, prices and empty search',()=>{const s=createPackage('tklh');const items=searchListings(s,'','photo','lo',null);expect(items).toHaveLength(16);expect(items[0].price).toBeLessThanOrEqual(items[1].price);expect(searchListings(s,'zzzzzzzz','all','fit',null)).toEqual([]);});
 it('shows venue unavailability rather than accepting an invalid hall',()=>{const s=createPackage('tklh',{...DEFAULT_EVENT,men:1000,women:1000});expect(listings(s).filter(x=>x.category==='hall').every(x=>!x.available&&x.reason)).toBe(true);});
 it('adds a single item without overwriting the rest of a package',()=>{const s=createPackage('tklh');const item=listings(s).find(x=>x.value==='pm1'&&x.slot==='photoM');if(!item)throw new Error('missing photo');expect(item.price).toBe(2030);const next=addListing(s,item);expect(next.selections.photoM).toBe('pm1');expect(next.selections.kosha).toBe(s.selections.kosha);expect(next.event).toEqual(s.event);expect(grand(next)).toBe(grand(s)-1750);});
 it('adding a kosha clears an incompatible saved studio only',()=>{const s=createPackage('tklh');s.selections.studio=defaultStudio(s.selections.kosha??'K-H20');const item=listings(s).find(x=>x.slot==='kosha'&&x.value!==s.selections.kosha);if(!item)throw new Error('missing decor');const next=addListing(s,item);expect(next.selections.studio).toBeUndefined();expect(next.selections.kosha).toBe(item.value);expect(next.selections.look).toBeNull();expect(next.selections.entrance).toBe('E-A107');});
 it('hall listing price matches the same date used by packages',()=>{const s=createPackage('tklh');for(const item of listings(s).filter(x=>x.category==='hall')){const hall=CATALOG.venues.find(x=>x.id===item.value);if(hall)expect(item.available).toBe(venueState(hall,s.event).ok);}});
 it('lists the 19 groom cars at the day price with photos pending',()=>{const cars=listings(createPackage('tklh')).filter(x=>x.category==='cars');expect(cars).toHaveLength(19);expect(cars[0]).toMatchObject({price:3110,unit:'لليوم',pending:'car'});});
});
