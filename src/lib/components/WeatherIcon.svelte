<script lang="ts">
  import {
    Cloud,
    CloudDrizzle,
    CloudFog,
    CloudHail,
    CloudLightning,
    CloudMoon,
    CloudMoonRain,
    CloudRain,
    CloudSnow,
    CloudSun,
    CloudSunRain,
    Moon,
    Sun,
    Sunrise,
    Sunset,
  } from '@lucide/svelte';
  import type { Phase } from '../sun';
  import type { WeatherIcon } from '../weather';

  interface Props {
    icon: WeatherIcon;
    /** Part of the day there: clear skies show the sun, moon, sunrise or sunset. */
    phase: Phase;
    size?: number | string;
    strokeWidth?: number;
  }
  let { icon, phase, size = 17, strokeWidth = 2.1 }: Props = $props();

  const night = $derived(phase === 'night');
  const CLEAR = { night: Moon, dawn: Sunrise, morning: Sun, midday: Sun, afternoon: Sun, evening: Sunset };
  const Icon = $derived(
    {
      clear: CLEAR[phase],
      partly: night ? CloudMoon : CloudSun,
      cloudy: Cloud,
      fog: CloudFog,
      drizzle: CloudDrizzle,
      rain: CloudRain,
      showers: night ? CloudMoonRain : CloudSunRain,
      freezing: CloudHail,
      snow: CloudSnow,
      thunder: CloudLightning,
    }[icon],
  );
</script>

<Icon {size} {strokeWidth} />
