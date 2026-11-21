<template>
  <v-dialog v-model="dialogOpen" max-width="400">
    <v-card :title="`${plan.name} löschen?`">
      <v-card-actions>
        <v-spacer />
        <v-btn @click="dialogOpen = false"> Abbrechen </v-btn>
        <v-btn color="error" variant="flat" @click="confirmDelete()">
          Löschen
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script setup lang="ts">
import { useSplusStore } from '../stores/splus';
import { planKey } from '../lib/plans';
import type { Plan } from '../lib/plans';

const props = defineProps<{ plan: Plan }>();
const emit = defineEmits<{ 'on-delete': [] }>();
/* v-model: whether the dialog is open */
const dialogOpen = defineModel<boolean>({ default: false });

function confirmDelete() {
  dialogOpen.value = false;
  useSplusStore().deletePlan(planKey(props.plan));
  emit('on-delete');
}
</script>
