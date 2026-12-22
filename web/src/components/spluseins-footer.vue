<template>
  <div class="text-body-small text-medium-emphasis text-center pa-3">
    {{ new Date().getFullYear() }} ·
    <span class="font-weight-bold">SplusEins</span> ·
    <a
      class="text-decoration-none"
      href="#"
      @click.prevent="ui.aboutIsOpen = true"
      >Über</a
    >
    ·
    <router-link to="/impressum" class="text-decoration-none"
      >Impressum</router-link
    >
    ·
    <router-link to="/datenschutz" class="text-decoration-none"
      >Datenschutz</router-link
    >
  </div>
</template>

<script setup lang="ts">
import { useUiStore } from '../stores/ui';

const ui = useUiStore();
</script>
