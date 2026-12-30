<!-- 知华科技（上海如静知华信息科技有限公司） · https://www.zhuatech.cn/ · 商业授权微信 zhuatech / zhuatech2 -->
<script setup>
defineProps({ ride: { type: String, required: true } });
</script>
<template>
  <svg
    viewBox="0 0 80 76"
    fill="none"
    stroke="currentColor"
    stroke-width="2.3"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <g v-if="ride === 'A'">
      <circle cx="40" cy="32" r="25" fill="white" />
      <path d="M40 7V57M15 32H65M22 14L58 50M22 50L58 14" opacity=".55" />
      <path d="M26 67L40 32L54 67M19 67H61" stroke-width="3" />
      <circle cx="40" cy="32" r="4" fill="#f9bc58" />
      <g
        v-for="n in 8"
        :key="n"
        :transform="
          'translate(' +
          (40 + 25 * Math.cos((n * Math.PI) / 4)) +
          ' ' +
          (32 + 25 * Math.sin((n * Math.PI) / 4)) +
          ')'
        "
      >
        <rect
          x="-4"
          y="-2"
          width="8"
          height="7"
          rx="2"
          :fill="n % 2 ? '#ffcf7c' : '#d3eef9'"
        />
      </g>
    </g>
    <g v-else-if="ride === 'B'">
      <path fill="#fff" d="M11 30L40 15L69 30Z" />
      <path
        d="M20 30L40 15L30 30M50 30L40 15L60 30M40 15V6L52 9L40 12M40 30V61M22 30V61M58 30V61"
      />
      <path
        fill="#ffcf7c"
        d="M11 30H69V35Q64 41 58 35Q52 41 46 35Q40 41 34 35Q28 41 22 35Q16 41 11 35Z"
      />
      <path fill="white" d="M12 61H68V67H12Z" />
      <path
        d="M14 50H26L29 44L33 47M17 50L14 56M24 50L26 55M48 50H60L63 44L67 47M51 50L48 56M58 50L60 55"
        stroke-width="3.6"
      />
    </g>
    <g v-else-if="ride === 'C'">
      <path
        d="M9 68H71M16 42V68M28 48V68M41 31V68M53 21V68M65 34V68"
        opacity=".6"
      />
      <path d="M8 34Q25 66 40 32T72 37M8 40Q25 72 40 38T72 43" />
      <path fill="#ffcf7c" d="M12 24L23 32L34 29L31 40L21 42L12 36Z" />
      <circle cx="18" cy="23" r="3" />
      <circle cx="27" cy="25" r="3" />
      <path d="M9 17L16 12M4 25H8M27 16L30 12" />
    </g>
    <g v-else>
      <path
        d="M6 58Q14 51 23 58T40 58T57 58T74 58M12 68Q20 61 29 68T46 68T63 68"
      />
      <path fill="white" d="M12 31L29 14L51 31L63 20L74 34" />
      <path d="M15 38L25 29L35 36" opacity=".5" />
      <path fill="#ffcf7c" d="M10 42Q38 50 66 38Q64 59 22 54Z" />
      <path d="M31 34L27 44M44 32L40 43M58 30L54 42" stroke-width="4" />
    </g>
  </svg>
</template>
