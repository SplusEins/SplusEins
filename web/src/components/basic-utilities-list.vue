<template>
  <v-list>
    <v-list-item to="/" :prepend-icon="mdiHomeOutline" title="Start" />
    <v-list-item to="/mensa" :prepend-icon="mdiFoodForkDrink" title="Mensa" />
    <v-list-item to="/bus" :prepend-icon="mdiBus" title="Bus & Bahn" />
  </v-list>
</template>

<script setup lang="ts">
import { mdiHomeOutline, mdiFoodForkDrink, mdiBus } from '@mdi/js';
</script>
