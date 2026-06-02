"use client";

// import AIInterview2 from "@/features/interview/components/ai_interview2";
import AIInterview from "@/features/interview/components/ai_interview";

export default function AIInterviewTestPage() {
    return (
        <div className="bg-gradient-to-br from-blue-50 via-white to-green-50 py-8 min-h-screen flex items-start">
            <div className="w-full flex items-start justify-end">
                <div className="max-w-xl w-full">
                    <AIInterview />
                    {/* <AIInterview2 /> */}
                </div>
            </div>
        </div>
    );
}
