/**
 * Icon resolver for DB-sourced data.
 *
 * The database stores lucide icon NAMES (serialized from icon components at
 * build time); the app maps them back to components here so no component
 * references ever travel through JSON.
 */
import {
  Stethoscope,
  Eye,
  Glasses,
  ScanEye,
  HeartPulse,
  Camera,
  Microscope,
  GraduationCap,
  ClipboardList,
  BookOpen,
  Building2,
  Globe2,
  Scan,
  Baby,
  Syringe,
  FlaskConical,
  Sparkles,
  type LucideIcon,
} from 'lucide-react';

const ICON_MAP: Record<string, LucideIcon> = {
  Stethoscope,
  Eye,
  Glasses,
  ScanEye,
  HeartPulse,
  Camera,
  Microscope,
  GraduationCap,
  ClipboardList,
  BookOpen,
  Building2,
  Globe2,
  Scan,
  Baby,
  Syringe,
  FlaskConical,
  Sparkles,
};

/** Resolve a stored icon name to a lucide component; falls back to Eye. */
export function resolveIcon(name?: string | null): LucideIcon {
  return (name && ICON_MAP[name]) || Eye;
}
