import type { ReactNode } from 'react';

export type DescriptionItem = { term: ReactNode; value: ReactNode; hidden?: boolean };

function isEmpty(value: ReactNode) {
  if (value === null || value === undefined || value === false) return true;
  if (typeof value === 'string') { const text = value.trim(); return text === '' || /^unavailable$/i.test(text); }
  return false;
}

/** Label/value pairs with one label style; empty and "unavailable" values are not rendered (UIX-05). */
export function DescriptionList({ items, layout = 'stacked', className, itemClassName, valueClassName }: {
  items: DescriptionItem[]; layout?: 'stacked' | 'inline'; className?: string; itemClassName?: string; valueClassName?: string;
}) {
  const shown = items.filter((item) => !item.hidden && !isEmpty(item.value));
  if (shown.length === 0) return null;
  return <dl data-slot="description-list" data-layout={layout} className={className ? `lms-description-list ${className}` : 'lms-description-list'}>
    {shown.map((item, index) => <div key={index} className={itemClassName ? `lms-description-item ${itemClassName}` : 'lms-description-item'}>
      <dt className="lms-metadata">{item.term}</dt>
      <dd className={valueClassName}>{item.value}</dd>
    </div>)}
  </dl>;
}
