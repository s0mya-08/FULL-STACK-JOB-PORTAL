import { createSlice } from "@reduxjs/toolkit";

const applicationSlice = createSlice({
    name:'application',
    initialState:{
        applicants:null,
    },
    reducers:{
        setApplicationStatus: (state, { payload }) => {
            const application = state.applicants?.applications.find(item => item._id === payload.id);
            if (application) application.status = payload.status;
        },
        setAllApplicants:(state,action) => {
            state.applicants = action.payload;
        }
    }
});
export const {setAllApplicants, setApplicationStatus} = applicationSlice.actions;
export default applicationSlice.reducer;