import { apiSlice } from '../api/apiSlice';

/**
 * AHU (Air Handling Unit) RTK Query API Slice.
 * Integrates AHU Parent Master, AHU Component Master, Component Assignments,
 * Component Technical Details, and scoped Item Catalog Filter Options.
 */
export const ahuApi = apiSlice.injectEndpoints({
  endpoints: (builder) => ({
    // --- AHU Meta ---
    getAhuMeta: builder.query({
      query: () => ({
        url: '/ahus/meta',
        method: 'get',
      }),
      providesTags: [{ type: 'AhuMeta', id: 'META' }],
    }),

    // --- AHU Parent Master ---
    getAhus: builder.query({
      query: (params = {}) => ({
        url: '/ahus',
        method: 'get',
        params,
      }),
      providesTags: (result) =>
        result?.ahus
          ? [
              ...result.ahus.map(({ _id }) => ({ type: 'Ahus', id: _id })),
              { type: 'Ahus', id: 'LIST' },
            ]
          : [{ type: 'Ahus', id: 'LIST' }],
    }),
    getAhuById: builder.query({
      query: (id) => ({
        url: `/ahus/${id}`,
        method: 'get',
      }),
      providesTags: (result, error, id) => [{ type: 'Ahus', id }],
    }),
    createAhu: builder.mutation({
      query: (data) => ({
        url: '/ahus',
        method: 'post',
        data,
      }),
      invalidatesTags: [{ type: 'Ahus', id: 'LIST' }],
    }),
    updateAhu: builder.mutation({
      query: ({ id, ...data }) => ({
        url: `/ahus/${id}`,
        method: 'put',
        data,
      }),
      invalidatesTags: (result, error, { id }) => [
        { type: 'Ahus', id },
        { type: 'Ahus', id: 'LIST' },
      ],
    }),
    updateAhuStatus: builder.mutation({
      query: ({ id, isActive }) => ({
        url: `/ahus/${id}/status`,
        method: 'patch',
        data: { isActive },
      }),
      invalidatesTags: (result, error, { id }) => [
        { type: 'Ahus', id },
        { type: 'Ahus', id: 'LIST' },
      ],
    }),

    // --- AHU Component Master ---
    getAhuComponents: builder.query({
      query: (params = {}) => ({
        url: '/ahu-components',
        method: 'get',
        params,
      }),
      providesTags: (result) =>
        result?.components
          ? [
              ...result.components.map(({ _id }) => ({ type: 'AhuComponents', id: _id })),
              { type: 'AhuComponents', id: 'LIST' },
            ]
          : [{ type: 'AhuComponents', id: 'LIST' }],
    }),
    getAhuComponentById: builder.query({
      query: (id) => ({
        url: `/ahu-components/${id}`,
        method: 'get',
      }),
      providesTags: (result, error, id) => [{ type: 'AhuComponents', id }],
    }),
    createAhuComponent: builder.mutation({
      query: (data) => ({
        url: '/ahu-components',
        method: 'post',
        data,
      }),
      invalidatesTags: [{ type: 'AhuComponents', id: 'LIST' }],
    }),
    updateAhuComponent: builder.mutation({
      query: ({ id, ...data }) => ({
        url: `/ahu-components/${id}`,
        method: 'put',
        data,
      }),
      invalidatesTags: (result, error, { id }) => [
        { type: 'AhuComponents', id },
        { type: 'AhuComponents', id: 'LIST' },
        { type: 'Ahus', id: 'LIST' },
      ],
    }),
    updateAhuComponentStatus: builder.mutation({
      query: ({ id, isActive }) => ({
        url: `/ahu-components/${id}/status`,
        method: 'patch',
        data: { isActive },
      }),
      invalidatesTags: (result, error, { id }) => [
        { type: 'AhuComponents', id },
        { type: 'AhuComponents', id: 'LIST' },
        { type: 'Ahus', id: 'LIST' },
      ],
    }),
    deleteAhuComponent: builder.mutation({
      query: (id) => ({
        url: `/ahu-components/${id}`,
        method: 'delete',
      }),
      invalidatesTags: (result, error, id) => [
        { type: 'AhuComponents', id },
        { type: 'AhuComponents', id: 'LIST' },
      ],
    }),

    // --- AHU Component Assignments ---
    getAhuAssignments: builder.query({
      query: ({ ahuId, params = {} }) => ({
        url: `/ahus/${ahuId}/components`,
        method: 'get',
        params,
      }),
      providesTags: (result, error, { ahuId }) => [{ type: 'Ahus', id: `ASSIGN_${ahuId}` }],
    }),
    assignAhuComponents: builder.mutation({
      query: ({ ahuId, ...data }) => ({
        url: `/ahus/${ahuId}/components`,
        method: 'post',
        data,
      }),
      invalidatesTags: (result, error, { ahuId }) => [
        { type: 'Ahus', id: ahuId },
        { type: 'Ahus', id: `ASSIGN_${ahuId}` },
        { type: 'Ahus', id: 'LIST' },
      ],
    }),
    updateAhuAssignments: builder.mutation({
      query: ({ ahuId, ...data }) => ({
        url: `/ahus/${ahuId}/components`,
        method: 'put',
        data,
      }),
      invalidatesTags: (result, error, { ahuId }) => [
        { type: 'Ahus', id: ahuId },
        { type: 'Ahus', id: `ASSIGN_${ahuId}` },
        { type: 'Ahus', id: 'LIST' },
      ],
    }),
    removeAhuAssignment: builder.mutation({
      query: ({ ahuId, componentId }) => ({
        url: `/ahus/${ahuId}/components/${componentId}`,
        method: 'delete',
      }),
      invalidatesTags: (result, error, { ahuId }) => [
        { type: 'Ahus', id: ahuId },
        { type: 'Ahus', id: `ASSIGN_${ahuId}` },
        { type: 'Ahus', id: 'LIST' },
      ],
    }),

    // --- Component Technical Details ---
    getAhuComponentDetail: builder.query({
      query: ({ ahuId, componentId }) => ({
        url: `/ahus/${ahuId}/components/${componentId}/technical-details`,
        method: 'get',
      }),
      providesTags: (result, error, { ahuId, componentId }) => [
        { type: 'Ahus', id: `DETAIL_${ahuId}_${componentId}` },
      ],
    }),
    createAhuComponentDetail: builder.mutation({
      query: ({ ahuId, componentId, ...data }) => ({
        url: `/ahus/${ahuId}/components/${componentId}/technical-details`,
        method: 'post',
        data,
      }),
      invalidatesTags: (result, error, { ahuId, componentId }) => [
        { type: 'Ahus', id: ahuId },
        { type: 'Ahus', id: `ASSIGN_${ahuId}` },
        { type: 'Ahus', id: `DETAIL_${ahuId}_${componentId}` },
      ],
    }),
    updateAhuComponentDetail: builder.mutation({
      query: ({ ahuId, componentId, ...data }) => ({
        url: `/ahus/${ahuId}/components/${componentId}/technical-details`,
        method: 'put',
        data,
      }),
      invalidatesTags: (result, error, { ahuId, componentId }) => [
        { type: 'Ahus', id: ahuId },
        { type: 'Ahus', id: `ASSIGN_${ahuId}` },
        { type: 'Ahus', id: `DETAIL_${ahuId}_${componentId}` },
      ],
    }),

    // --- Scoped Item Catalog Filter Options ---
    getAhuFilterOptions: builder.query({
      query: (params = {}) => ({
        url: '/ahus/filter-options',
        method: 'get',
        params,
      }),
      providesTags: [{ type: 'AhuFilterOptions', id: 'LIST' }],
    }),
  }),
});

export const {
  useGetAhuMetaQuery,
  useGetAhusQuery,
  useGetAhuByIdQuery,
  useCreateAhuMutation,
  useUpdateAhuMutation,
  useUpdateAhuStatusMutation,
  useGetAhuComponentsQuery,
  useGetAhuComponentByIdQuery,
  useCreateAhuComponentMutation,
  useUpdateAhuComponentMutation,
  useUpdateAhuComponentStatusMutation,
  useDeleteAhuComponentMutation,
  useGetAhuAssignmentsQuery,
  useAssignAhuComponentsMutation,
  useUpdateAhuAssignmentsMutation,
  useRemoveAhuAssignmentMutation,
  useGetAhuComponentDetailQuery,
  useCreateAhuComponentDetailMutation,
  useUpdateAhuComponentDetailMutation,
  useGetAhuFilterOptionsQuery,
  useLazyGetAhuFilterOptionsQuery,
} = ahuApi;
