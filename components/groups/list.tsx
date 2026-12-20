'use client';

import { useState, useEffect } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { PeopleIcon, PinIcon } from '@/components/map/icons';
import { useTranslations } from 'next-intl';

interface Group {
  id: string;
  name: string;
  description?: string;
  location_name: string;
  members_count: number;
  photo?: string;
}

interface GroupsListProps {
  lat: number;
  lng: number;
  radius?: number;
}

export function GroupsList({ lat, lng, radius = 50 }: GroupsListProps) {
  const t = useTranslations('groups');
  const [groups, setGroups] = useState<Group[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchGroups = async () => {
      try {
        const res = await fetch(`/api/groups?lat=${lat}&lng=${lng}&radius=${radius}`);
        if (res.ok) {
          const data = await res.json();
          setGroups(data.groups);
        }
      } catch (error) {
        console.error('Failed to load groups:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchGroups();
  }, [lat, lng, radius]);

  if (loading) {
    return <div className="text-center text-[13px] text-fg-3">{t('loading')}</div>;
  }

  if (groups.length === 0) {
    return <div className="text-center text-[13px] text-fg-4">{t('empty')}</div>;
  }

  return (
    <div className="flex flex-col gap-2.5">
      {groups.map((group, i) => (
        <Link
          key={group.id}
          href={`/app/groups/${group.id}`}
          className="glass block animate-in rounded-card px-4 py-3.5 transition-all duration-200 hover:shadow-glow active:scale-[0.99]"
          style={{ animationDelay: `${Math.min(i, 6) * 50}ms` }}
        >
          <div className="flex gap-3">
            {group.photo && (
              <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-[12px]">
                <Image src={group.photo} alt={group.name} fill className="object-cover" />
              </div>
            )}
            <div className="min-w-0 flex-1">
              <h3 className="truncate text-[14px] font-semibold text-fg">{group.name}</h3>
              {group.description && <p className="text-[12px] text-fg-3 line-clamp-2">{group.description}</p>}
              <p className="mt-1 flex items-center gap-1 text-[12px] text-fg-4">
                <PinIcon size={12} />
                {group.location_name}
              </p>
              <p className="mt-0.5 flex items-center gap-1 text-[11px] text-fg-4">
                <PeopleIcon size={12} />
                {t('membersCount', { count: group.members_count })}
              </p>
            </div>
          </div>
        </Link>
      ))}
    </div>
  );
}
