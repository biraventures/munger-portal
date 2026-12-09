// Required environment variables in .env:
//
// SMS_URL=https://your-sms-gateway-url
// SMS_API_KEY=your_api_key
// SMS_SENDER_ID=your_sender_id
// SMS_ROUTE_ID=your_route_id
// SMS_DLTTEMPLATE_ID=your_dlt_template_id
// SMS_PE_ID=your_pe_id

import axios from "axios"

const smsUrl = process.env.SMS_URL

export const successfulPaymentAcknowledgementSms = async (wardNo: string, oldHoldingNo: string, holdingNo: string, amountReceived: string, number: string | number) => {
    const messageBody = `Received amount of Rs. ${amountReceived} against Ward No ${wardNo}, Old Holding No ${oldHoldingNo}, Holding No ${holdingNo}, Date ${new Date().toLocaleString('en-US', { hour12: true })}.Munger Nagar Nigam`
    const apiKey = process.env.SMS_API_KEY
    const senderId = process.env.SMS_SENDER_ID
    const routeId = process.env.SMS_ROUTE_ID
    const dltTemplateId = process.env.SMS_DLTTEMPLATE_ID
    const peId = process.env.SMS_PE_ID

    if (!apiKey || !senderId || !routeId || !dltTemplateId || !peId) {
        throw new Error("Missing SMS configuration in environment variables")
    }

    const dataToSend = {
        APIKey: apiKey,
        senderid: senderId,
        channel: "Trans",
        DCS: 0,
        flashsms: 0,
        number: number.toString(),
        text: messageBody,
        route: routeId,
        dlttemplateid: dltTemplateId,
        peid: peId
    }

    if (!smsUrl) {
        throw new Error("SMS_URL is not defined in environment variables")
    }

    const result = await axios.get(smsUrl, { params: dataToSend })

    if (result.data.ErrorCode === "000") {
        return true
    } else {
        return false
    }

}