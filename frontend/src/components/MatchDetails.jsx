const MatchDetails = ({ match }) => {
    if (!match) return null
    const { percentage, matchedSkills, missingSkills, components } = match
    return (
        <div className="mt-3 space-y-1 text-sm text-gray-600 break-words">
            <p className="font-semibold text-[#7209b7]">{percentage}% relevance</p>
            <p>Matched skills — {matchedSkills.join(', ') || 'None'}</p>
            <p>Missing skills — {missingSkills.join(', ') || 'None'}</p>
            <p className="text-xs">
                {[
                    components.experience === 1 && 'Meets experience requirement',
                    components.location === 1 && 'Location matches',
                    components.semantic !== null && 'Includes semantic similarity',
                    components.recency > 0.75 && 'Recently posted'
                ].filter(Boolean).join(' · ')}
            </p>
        </div>
    )
}

export default MatchDetails
