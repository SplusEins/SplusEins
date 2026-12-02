<!-- A button which shows icon and text on big screens and only the icon on small ones -->
<template>
  <v-btn
    v-if="breakpoint"
    variant="outlined"
    rounded="pill"
    class="mr-2"
    :prepend-icon="icon"
    @click="$emit('click')"
  >
    {{ text }}
  </v-btn>
  <v-btn
    v-else
    v-tooltip:bottom="text"
    :icon="icon"
    :aria-label="text"
    @click="$emit('click')"
  />
</template>

<script setup lang="ts">
defineProps<{
  /* true: show icon and text */
  breakpoint: boolean;
  icon: string;
  text: string;
}>();
defineEmits<{ click: [] }>();
</script>
