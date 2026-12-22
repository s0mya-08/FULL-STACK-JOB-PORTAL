import React, { useEffect, useState } from 'react'
import Navbar from '../shared/Navbar'
import ApplicantsTable from './ApplicantsTable'
import axios from 'axios';
import { APPLICATION_API_END_POINT } from '@/utils/constant';
import { useParams } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { setAllApplicants } from '@/redux/applicationSlice'; //stores the fetched applicants in Redux.
//useDispatch — dispatches the Redux action.
//useSelector — reads applicants from Redux.
const Applicants = () => {
    const params = useParams();
    const dispatch = useDispatch();
    const {applicants} = useSelector(store=>store.application);

    const [error, setError] = useState("");
    const recruiterId = useSelector(store => store.auth.user?._id);
    useEffect(() => {
        const controller = new AbortController();
        dispatch(setAllApplicants(null));
        setError("");
        const fetchAllApplicants = async () => {
            try {
                const res = await axios.get(`${APPLICATION_API_END_POINT}/${params.id}/applicants`, { withCredentials: true, signal: controller.signal });
                dispatch(setAllApplicants(res.data.job)); //Store the backend response in Redux
            } catch (error) {
                if (!axios.isCancel(error)) setError(error.response?.data?.message || "Could not load applicants.");
            }
        }
        fetchAllApplicants();
        return () => controller.abort();
    }, [params.id, recruiterId, dispatch]);
    return (
        <div>
            <Navbar />
            <div className='max-w-7xl mx-auto'>
                {error ? <p role="alert">{error}</p> : applicants?._id === params.id && applicants.created_by === recruiterId ? <>
                    <h1 className="font-bold text-xl my-5">Applicants ({applicants.applications.length}) · {applicants.title}</h1>
                    <ApplicantsTable />
                </> : <p>Loading applicants…</p>}
            </div>
        </div>
    )
}

export default Applicants